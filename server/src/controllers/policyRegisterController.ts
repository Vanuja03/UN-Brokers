import { PolicyRegister } from '../models/PolicyRegister.js';
import { NonMotorPolicyRegister } from '../models/NonMotorPolicyRegister.js';
import { recordAudit } from '../services/audit.js';
import { renderPolicyReportPdf } from '../services/policyReportPdf.js';
import { ensureSettings } from '../services/settings.js';
import { sendData } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex } from '../utils/sanitize.js';

function requireId(id: string | string[] | undefined) {
  if (!id || Array.isArray(id)) throw new AppError(404, 'Registered policy not found.');
  return id;
}

function reportDay(value: unknown, end: boolean) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

type NonMotorRow = {
  _id: unknown;
  debitDate: Date;
  riskDate: Date;
  renewalDate?: Date | null;
  debitNoteNo?: string;
  customerName: string;
  postalAddress?: string;
  locationAddress?: string;
  sumInsured?: number;
  policyNumber: string;
  product?: string;
  vehicleNumber?: string;
  deptVehicleNo?: string;
  premiumExRccTc: number;
  premiumRcc: number;
  premiumTc: number;
  premiumIncludingTax: number;
  exCommissionRate?: number;
  rccCommissionRate?: number;
  tcCommissionRate?: number;
  exCommission: number;
  rccCommission: number;
  tcCommission: number;
  paidAmount?: number | null;
  dueAmount?: number | null;
  insuranceCompany: string;
  branch?: string;
  salesPerson?: string;
  agentCode?: string;
  special: string;
  telephone?: string;
  unSalesPerson?: string;
  commissionReceived?: boolean;
  commissionReference?: string;
  commissionReceivedDate?: Date | null;
  receivedExCommission?: number | null;
  receivedRccCommission?: number | null;
  receivedTcCommission?: number | null;
};

function mapNonMotor(row: NonMotorRow) {
  return {
    _id: row._id,
    source: 'non-motor' as const,
    entryDate: row.debitDate,
    riskDate: row.riskDate,
    renewalDate: row.renewalDate,
    debitNoteNo: row.debitNoteNo,
    customerName: row.customerName,
    postalAddress: row.postalAddress,
    locationAddress: row.locationAddress,
    sumInsured: row.sumInsured,
    policyNumber: row.policyNumber,
    product: row.product,
    vehicleNumber: row.vehicleNumber,
    deptVehicleNo: row.deptVehicleNo,
    premiumNet: row.premiumExRccTc,
    premiumRcc: row.premiumRcc,
    premiumTc: row.premiumTc,
    premiumIncludingTax: row.premiumIncludingTax,
    netCommissionRate: row.exCommissionRate,
    rccCommissionRate: row.rccCommissionRate,
    tcCommissionRate: row.tcCommissionRate,
    basicCommission: row.exCommission,
    rccCommission: row.rccCommission,
    tcCommission: row.tcCommission,
    paidAmount: row.paidAmount,
    dueAmount: row.dueAmount,
    insuranceCompany: row.insuranceCompany,
    branch: row.branch || '',
    salesPerson: row.salesPerson,
    agentCode: row.agentCode,
    special: row.special,
    telephone: row.telephone || '',
    unSalesPerson: row.unSalesPerson || '',
    commissionReceived: row.commissionReceived,
    commissionReference: row.commissionReference,
    commissionReceivedDate: row.commissionReceivedDate,
    receivedExCommission: row.receivedExCommission,
    receivedRccCommission: row.receivedRccCommission,
    receivedTcCommission: row.receivedTcCommission,
  };
}

async function registerRows(from: Date | null, to: Date | null, limit: number) {
  const range: Record<string, Date> = {};
  if (from) range.$gte = from;
  if (to) range.$lte = to;
  const dated = Object.keys(range).length > 0;
  const [motorRows, nonMotorRows] = await Promise.all([
    PolicyRegister.find(dated ? { entryDate: range } : {}).sort({ entryDate: 1, customerName: 1 }).limit(limit),
    NonMotorPolicyRegister.find(dated ? { debitDate: range } : {}).sort({ debitDate: 1, customerName: 1 }).limit(limit),
  ]);
  return [
    ...motorRows.map((row) => ({ ...row.toObject(), source: 'register' as const })),
    ...nonMotorRows.map((row) => mapNonMotor(row)),
  ];
}

export const listPolicyRegisters = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter: Record<string, unknown> = {};
  if (search) {
    const term = escapeRegex(search);
    filter.$or = ['policyNumber', 'vehicleNumber', 'customerName', 'telephone', 'debitNoteNo', 'product', 'locationAddress'].map((field) => ({
      [field]: { $regex: term, $options: 'i' },
    }));
  }
  const [motorRows, nonMotorRows] = await Promise.all([
    PolicyRegister.find(filter).sort({ entryDate: -1, customerName: 1 }).limit(500),
    NonMotorPolicyRegister.find(search ? {
      $or: ['policyNumber', 'customerName', 'product', 'debitNoteNo', 'locationAddress', 'vehicleNumber'].map((field) => ({
        [field]: { $regex: escapeRegex(search), $options: 'i' },
      })),
    } : {}).sort({ debitDate: -1, customerName: 1 }).limit(500),
  ]);
  const rows = [
    ...motorRows.map((row) => ({ ...row.toObject(), source: 'register' as const })),
    ...nonMotorRows.map((row) => mapNonMotor(row)),
  ].sort((a, b) => new Date(b.entryDate || 0).getTime() - new Date(a.entryDate || 0).getTime());
  sendData(res, rows.slice(0, 500));
});

export const listPolicyRegisterReport = asyncHandler(async (req, res) => {
  const from = reportDay(req.query.from, false);
  const to = reportDay(req.query.to, true);
  const rows = await registerRows(from, to, 5000);
  rows.sort((a, b) => new Date(a.entryDate || 0).getTime() - new Date(b.entryDate || 0).getTime());
  sendData(res, rows);
});

const incentiveSales = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'] as const;
const incentiveProducts = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'] as const;
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function incentivePercent(amount: number, rate: number) {
  return Math.round((Math.round(amount * 100) * rate) / 100) / 100;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function incentiveProduct(value?: string) {
  const text = (value || '').trim().toLowerCase();
  if (text === 'motor') return 'Motor';
  if (text === 'fire') return 'Fire';
  if (text === 'miscellaneous') return 'Miscellaneous';
  if (text === 'marine') return 'Marine';
  if (text === 'health' || text === 'medical') return 'Health';
  return '';
}

function emptyIncentive() {
  return { ex: 0, rcc: 0, tc: 0 };
}

export const listUnSalesIncentiveReport = asyncHandler(async (req, res) => {
  const requested = Number(req.query.year);
  const year = Number.isInteger(requested) && requested >= 2000 && requested <= 2100 ? requested : new Date().getFullYear();
  const settings = await ensureSettings();
  const rates = new Map<string, { exRcc: number; rcc: number; tc: number }>();
  for (const rate of settings.unSalesIncentiveRates || []) {
    rates.set(`${rate.salesCode}|${rate.product}`, { exRcc: rate.exRcc || 0, rcc: rate.rcc || 0, tc: rate.tc || 0 });
  }
  const buckets = incentiveSales.map(() => Array.from({ length: 12 }, emptyIncentive));
  const rows = await registerRows(reportDay(`${year}-01-01`, false), reportDay(`${year}-12-31`, true), 5000);
  for (const row of rows) {
    const sales = incentiveSales.find((name) => name.toLowerCase() === (row.unSalesPerson || '').trim().toLowerCase());
    const product = incentiveProduct(row.product);
    const debit = row.entryDate ? new Date(row.entryDate) : null;
    if (!sales || !product || !debit || Number.isNaN(debit.getTime()) || debit.getUTCFullYear() !== year) continue;
    const rate = rates.get(`${sales}|${product}`);
    if (!rate) continue;
    const bucket = buckets[incentiveSales.indexOf(sales)][debit.getUTCMonth()];
    bucket.ex = roundMoney(bucket.ex + incentivePercent(row.premiumNet || 0, rate.exRcc));
    bucket.rcc = roundMoney(bucket.rcc + incentivePercent(row.premiumRcc || 0, rate.rcc));
    bucket.tc = roundMoney(bucket.tc + incentivePercent(row.premiumTc || 0, rate.tc));
  }
  const people = incentiveSales.map((salesCode, index) => {
    const months = buckets[index].map((bucket, month) => ({
      month: month + 1,
      label: monthNames[month],
      ...bucket,
      total: roundMoney(bucket.ex + bucket.rcc + bucket.tc),
    }));
    const total = months.reduce((sum, month) => ({
      ex: roundMoney(sum.ex + month.ex),
      rcc: roundMoney(sum.rcc + month.rcc),
      tc: roundMoney(sum.tc + month.tc),
    }), emptyIncentive());
    return { salesCode, months, total: { ...total, total: roundMoney(total.ex + total.rcc + total.tc) } };
  });
  const totalMonths = monthNames.map((label, month) => {
    const summed = people.reduce((sum, person) => ({
      ex: roundMoney(sum.ex + person.months[month].ex),
      rcc: roundMoney(sum.rcc + person.months[month].rcc),
      tc: roundMoney(sum.tc + person.months[month].tc),
    }), emptyIncentive());
    return { month: month + 1, label, ...summed, total: roundMoney(summed.ex + summed.rcc + summed.tc) };
  });
  const grand = totalMonths.reduce((sum, month) => ({
    ex: roundMoney(sum.ex + month.ex),
    rcc: roundMoney(sum.rcc + month.rcc),
    tc: roundMoney(sum.tc + month.tc),
  }), emptyIncentive());
  sendData(res, {
    year,
    products: incentiveProducts,
    people,
    total: { months: totalMonths, ...grand, total: roundMoney(grand.ex + grand.rcc + grand.tc) },
  });
});

export const downloadPolicyRegisterReport = asyncHandler(async (req, res) => {
  const settings = await ensureSettings();
  const pdf = await renderPolicyReportPdf({
    companyName: settings.companyName,
    telephone: settings.telephone || '',
    email: settings.email || '',
    address: settings.address || '',
    topic: req.body.topic,
    subtitle: req.body.subtitle || '',
    groups: req.body.groups,
  });
  const filename = String(req.body.topic).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'policy-report';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
  res.send(pdf);
});

export const createPolicyRegister = asyncHandler(async (req, res) => {
  const row = await PolicyRegister.create(req.body);
  await recordAudit(req, 'policy_register_create', 'policy-register', row.id);
  sendData(res, row, 'Policy registered.', 201);
});

export const updatePolicyRegister = asyncHandler(async (req, res) => {
  const row = await PolicyRegister.findByIdAndUpdate(requireId(req.params.id), req.body, { new: true, runValidators: true });
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, 'policy_register_update', 'policy-register', row.id);
  sendData(res, row, 'Registered policy updated.');
});

export const deletePolicyRegister = asyncHandler(async (req, res) => {
  const row = await PolicyRegister.findByIdAndDelete(requireId(req.params.id));
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, 'policy_register_delete', 'policy-register', row.id);
  sendData(res, { id: row.id }, 'Registered policy deleted.');
});
