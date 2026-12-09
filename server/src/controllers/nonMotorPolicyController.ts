import type { Request } from 'express';
import { NonMotorPolicyRegister } from '../models/NonMotorPolicyRegister.js';
import { PolicyRegister } from '../models/PolicyRegister.js';
import { recordAudit } from '../services/audit.js';
import { nonMotorRenewalColumns, renderPolicyRenewalPdf } from '../services/policyRenewalPdf.js';
import { ensureSettings } from '../services/settings.js';
import { sendData } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { debitNoteTaken } from '../services/debitNoteNo.js';
import { escapeRegex } from '../utils/sanitize.js';

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Status = 'ren' | 'new' | 'refund' | 'additional';
type RenewalResult = '' | 'done' | 'cancel' | 'sold';

type RegisterRow = {
  _id: unknown;
  debitDate: Date;
  riskDate: Date;
  debitNoteNo?: string;
  customerName: string;
  postalAddress?: string;
  locationAddress?: string;
  sumInsured: number;
  policyNumber: string;
  product: string;
  renewalDate?: Date | null;
  premiumExRccTc: number;
  thisYearPremium?: number | null;
  insuranceCompany: string;
  branch?: string;
  salesPerson?: string;
  agentCode?: string;
  unSalesPerson?: string;
  telephone?: string;
  special: Status;
  renewalResult?: RenewalResult;
  commissionReceived?: boolean;
  remarks?: string;
};

function requireId(id: string | string[] | undefined) {
  if (!id || Array.isArray(id)) throw new AppError(404, 'Registered policy not found.');
  return id;
}

function monthNumber(month: string) {
  if (!/^\d{1,2}$/.test(month)) return null;
  const value = Number(month);
  return value >= 1 && value <= 12 ? value : null;
}

function statusText(status: Status) {
  if (status === 'new') return 'New';
  if (status === 'refund') return 'Refund';
  if (status === 'additional') return 'Additional';
  return 'Ren';
}

function toRenewalView(row: RegisterRow, source: 'non-motor' | 'register' = 'non-motor') {
  return {
    _id: row._id,
    source,
    entryDate: row.debitDate,
    debitNoteNo: row.debitNoteNo || '',
    policyNumber: row.policyNumber,
    product: row.product,
    fromDate: row.riskDate,
    toDate: row.renewalDate ?? null,
    customerName: row.customerName,
    postalAddress: row.postalAddress || '',
    locationAddress: row.locationAddress || '',
    sumInsured: row.sumInsured,
    lastYearPremium: row.premiumExRccTc,
    thisYearPremium: row.thisYearPremium ?? null,
    insuranceCompany: row.insuranceCompany,
    branch: row.branch || '',
    salesPerson: row.salesPerson || '',
    speciCo: row.agentCode || '',
    unSalesPerson: row.unSalesPerson || '',
    contactNo: row.telephone || '',
    status: row.special,
    renewalResult: row.renewalResult || '',
    commissionReceived: row.commissionReceived === true,
    remarks: row.remarks || '',
  };
}

function unifiedRenewalView(row: {
  _id: unknown;
  entryDate: Date;
  riskDate: Date;
  renewalDate?: Date | null;
  debitNoteNo?: string;
  customerName: string;
  postalAddress?: string;
  locationAddress?: string;
  sumInsured: number;
  policyNumber: string;
  product?: string;
  premiumNet: number;
  thisYearPremium?: number | null;
  insuranceCompany: string;
  branch?: string;
  salesPerson?: string;
  agentCode?: string;
  unSalesPerson?: string;
  telephone?: string;
  special: Status;
  renewalResult?: RenewalResult;
  commissionReceived?: boolean;
  remarks?: string;
}) {
  return toRenewalView({
    _id: row._id,
    debitDate: row.entryDate,
    riskDate: row.riskDate,
    debitNoteNo: row.debitNoteNo,
    customerName: row.customerName,
    postalAddress: row.postalAddress,
    locationAddress: row.locationAddress,
    sumInsured: row.sumInsured,
    policyNumber: row.policyNumber,
    product: row.product || '',
    renewalDate: row.renewalDate,
    premiumExRccTc: row.premiumNet,
    thisYearPremium: row.thisYearPremium,
    insuranceCompany: row.insuranceCompany,
    branch: row.branch,
    salesPerson: row.salesPerson,
    agentCode: row.agentCode,
    unSalesPerson: row.unSalesPerson,
    telephone: row.telephone,
    special: row.special,
    renewalResult: row.renewalResult,
    commissionReceived: row.commissionReceived,
    remarks: row.remarks,
  }, 'register');
}

async function nonMotorRenewalRows(query: Request['query']) {
  const { filter } = listQuery(query);
  const [legacy, unified] = await Promise.all([
    NonMotorPolicyRegister.find(filter).sort({ renewalDate: 1, customerName: 1 }).limit(500),
    PolicyRegister.find({ ...filter, product: { $regex: '^(?!motor$).+', $options: 'i' } }).sort({ renewalDate: 1, customerName: 1 }).limit(500),
  ]);
  return [...legacy.map((row) => toRenewalView(row)), ...unified.map((row) => unifiedRenewalView(row))]
    .sort((left, right) => new Date(left.toDate || 0).getTime() - new Date(right.toDate || 0).getTime())
    .slice(0, 500);
}

function listQuery(query: Request['query']) {
  const month = typeof query.month === 'string' ? query.month : '';
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const category = typeof query.category === 'string' ? query.category : '';
  const commission = typeof query.commission === 'string' ? query.commission : '';
  const outcome = typeof query.outcome === 'string' ? query.outcome : '';
  const monthOfYear = month ? monthNumber(month) : null;
  const filter: Record<string, unknown> = {};
  if (monthOfYear) filter.$expr = { $eq: [{ $month: '$renewalDate' }, monthOfYear] };
  if (category === 'cancel' || category === 'sold') filter.renewalResult = category;
  if (category === 'cancel-sold') filter.renewalResult = { $in: ['cancel', 'sold'] };
  if (outcome === 'renewed') filter.renewalResult = 'done';
  if (outcome === 'lost') filter.renewalResult = { $ne: 'done' };
  if (commission === 'received') filter.commissionReceived = true;
  if (commission === 'pending') filter.commissionReceived = { $ne: true };
  if (search) {
    const term = escapeRegex(search);
    filter.$or = ['policyNumber', 'customerName', 'product', 'debitNoteNo'].map((field) => ({
      [field]: { $regex: term, $options: 'i' },
    }));
  }
  return { monthOfYear, search, filter };
}

function pdfDate(value: Date | string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getUTCFullYear()}`;
}

function pdfMoney(value: number | null | undefined) {
  if (value == null) return '';
  return new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(value || 0);
}

export const listNonMotorPolicyRegisters = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter: Record<string, unknown> = {};
  if (search) {
    const term = escapeRegex(search);
    filter.$or = ['policyNumber', 'customerName', 'product', 'debitNoteNo'].map((field) => ({
      [field]: { $regex: term, $options: 'i' },
    }));
  }
  const rows = await NonMotorPolicyRegister.find(filter).sort({ debitDate: -1, customerName: 1 }).limit(500);
  sendData(res, rows);
});

export const createNonMotorPolicyRegister = asyncHandler(async (req, res) => {
  if (await debitNoteTaken(req.body.debitNoteNo || '')) {
    throw new AppError(409, 'This debit note no already exists.', [{ field: 'debitNoteNo', message: 'Already exists.' }]);
  }
  const row = await NonMotorPolicyRegister.create(req.body);
  await recordAudit(req, 'non_motor_policy_register_create', 'non-motor-policy-register', row.id);
  sendData(res, row, 'Policy registered.', 201);
});

export const updateNonMotorPolicyRegister = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  if (await debitNoteTaken(req.body.debitNoteNo || '', { id, source: 'non-motor' })) {
    throw new AppError(409, 'This debit note no already exists.', [{ field: 'debitNoteNo', message: 'Already exists.' }]);
  }
  const row = await NonMotorPolicyRegister.findByIdAndUpdate(id, {
    ...req.body,
    supervisorChecked: false,
    supervisorCheckedAt: null,
    supervisorCheckedBy: '',
  }, { new: true, runValidators: true });
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, 'non_motor_policy_register_update', 'non-motor-policy-register', row.id);
  sendData(res, row, 'Registered policy updated.');
});

export const markNonMotorPolicyRegisterChecked = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const checked = Boolean(req.body.checked);
  const row = await NonMotorPolicyRegister.findByIdAndUpdate(id, {
    supervisorChecked: checked,
    supervisorCheckedAt: checked ? new Date() : null,
    supervisorCheckedBy: checked ? (req.admin?.name || '') : '',
  }, { new: true, runValidators: true });
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, checked ? 'non_motor_policy_register_checked' : 'non_motor_policy_register_unchecked', 'non-motor-policy-register', row.id);
  sendData(res, {
    supervisorChecked: row.supervisorChecked,
    supervisorCheckedAt: row.supervisorCheckedAt,
    supervisorCheckedBy: row.supervisorCheckedBy,
  }, checked ? 'Policy marked as checked.' : 'Policy check removed.');
});

export const deleteNonMotorPolicyRegister = asyncHandler(async (req, res) => {
  const row = await NonMotorPolicyRegister.findByIdAndDelete(requireId(req.params.id));
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, 'non_motor_policy_register_delete', 'non-motor-policy-register', row.id);
  sendData(res, { id: row.id }, 'Registered policy deleted.');
});

export const listNonMotorPolicyRenewals = asyncHandler(async (req, res) => {
  sendData(res, await nonMotorRenewalRows(req.query));
});

export const downloadNonMotorPolicyRenewals = asyncHandler(async (req, res) => {
  const { monthOfYear, search } = listQuery(req.query);
  const policies = await nonMotorRenewalRows(req.query);
  const settings = await ensureSettings();
  const period = monthOfYear ? monthNames[monthOfYear - 1] : 'All months';
  const pdf = await renderPolicyRenewalPdf({
    companyName: settings.companyName,
    telephone: settings.telephone || '',
    email: settings.email || '',
    address: settings.address || '',
    periodLabel: search ? `${period}  ·  Search: ${search.slice(0, 40)}` : period,
    title: 'NON-MOTOR POLICY RENEWAL LIST',
    columns: nonMotorRenewalColumns,
    rows: policies.map((view) => ({
        policyNumber: view.policyNumber,
        debitDate: pdfDate(view.entryDate),
        debitNoteNo: view.debitNoteNo,
        product: view.product,
        vehicleNumber: '',
        fromDate: pdfDate(view.fromDate),
        toDate: pdfDate(view.toDate),
        customerName: view.customerName,
        postalAddress: view.postalAddress,
        locationAddress: view.locationAddress,
        sumInsured: pdfMoney(view.sumInsured),
        lastYearPremium: pdfMoney(view.lastYearPremium),
        thisYearPremium: pdfMoney(view.thisYearPremium),
        insuranceCompany: view.insuranceCompany,
        branch: view.branch,
        salesPerson: view.salesPerson,
        speciCo: view.speciCo,
        unSalesPerson: view.unSalesPerson,
        status: statusText(view.status),
        renewalResult: view.renewalResult === 'done' || view.renewalResult === 'cancel' || view.renewalResult === 'sold' ? view.renewalResult : '',
        contactNo: view.contactNo,
        remarks: view.remarks,
      })),
  });
  const filename = monthOfYear ? `non-motor-policy-renewals-${period.toLowerCase()}.pdf` : 'non-motor-policy-renewals.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(pdf);
});

export const createNonMotorPolicyRenewal = asyncHandler(async () => {
  throw new AppError(400, 'Register the policy first. Renewals use the policy register.');
});

export const deleteNonMotorPolicyRenewal = asyncHandler(async () => {
  throw new AppError(400, 'Registered policies stay in the register. Remove one from the policy register tab.');
});

export const updateNonMotorPolicyRenewal = asyncHandler(async (req, res) => {
  const existing = await NonMotorPolicyRegister.findById(requireId(req.params.id));
  if (!existing) throw new AppError(404, 'Policy not found.');
  existing.thisYearPremium = req.body.thisYearPremium;
  existing.renewalResult = req.body.renewalResult;
  existing.remarks = req.body.remarks ?? '';
  await existing.save();
  await recordAudit(req, 'non_motor_policy_renewal_update', 'non-motor-policy-register', existing.id);
  sendData(res, toRenewalView(existing), 'This year premium saved.');
});
