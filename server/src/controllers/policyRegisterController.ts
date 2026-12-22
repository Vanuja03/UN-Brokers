import { PolicyRegister } from '../models/PolicyRegister.js';
import { NonMotorPolicyRegister } from '../models/NonMotorPolicyRegister.js';
import { recordAudit } from '../services/audit.js';
import { renderPolicyReportPdf } from '../services/policyReportPdf.js';
import { ensureSettings } from '../services/settings.js';
import { sendData } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveUnSalesCodes } from '../services/unSalesCodes.js';
import { debitNoteTaken } from '../services/debitNoteNo.js';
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
  createdAt?: Date;
  supervisorChecked?: boolean;
    supervisorCheckedAt?: Date | null;
    supervisorCheckedBy?: string;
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
    createdAt: row.createdAt,
    supervisorChecked: row.supervisorChecked || false,
    supervisorCheckedAt: row.supervisorCheckedAt || null,
    supervisorCheckedBy: row.supervisorCheckedBy || '',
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
  const month = Number(req.query.month);
  const year = Number(req.query.year);
  const checked = req.query.checked === 'checked' ? true : req.query.checked === 'unchecked' ? false : null;
  const hasMonth = Number.isInteger(month) && month >= 1 && month <= 12;
  const hasYear = Number.isInteger(year) && year >= 2000 && year <= 2100;
  const dated = (field: 'entryDate' | 'debitDate') => {
    const parts = [];
    if (hasYear) parts.push({ $eq: [{ $year: `$${field}` }, year] });
    if (hasMonth) parts.push({ $eq: [{ $month: `$${field}` }, month] });
    if (parts.length === 0) return {};
    return { $expr: parts.length === 1 ? parts[0] : { $and: parts } };
  };
  const checkedFilter = checked == null ? {} : { supervisorChecked: checked ? true : { $ne: true } };
  const motorSearch = search ? {
    $or: ['policyNumber', 'vehicleNumber', 'customerName', 'telephone', 'debitNoteNo', 'product', 'locationAddress'].map((field) => ({
      [field]: { $regex: escapeRegex(search), $options: 'i' },
    })),
  } : {};
  const nonMotorSearch = search ? {
    $or: ['policyNumber', 'customerName', 'product', 'debitNoteNo', 'locationAddress', 'vehicleNumber'].map((field) => ({
      [field]: { $regex: escapeRegex(search), $options: 'i' },
    })),
  } : {};
  const [motorRows, nonMotorRows] = await Promise.all([
    PolicyRegister.find({ ...motorSearch, ...dated('entryDate'), ...checkedFilter }).sort({ createdAt: -1 }).limit(500),
    NonMotorPolicyRegister.find({ ...nonMotorSearch, ...dated('debitDate'), ...checkedFilter }).sort({ createdAt: -1 }).limit(500),
  ]);
  const addedAt = (row: { createdAt?: Date; entryDate?: Date }) => {
    const created = row.createdAt ? new Date(row.createdAt).getTime() : 0;
    return created || new Date(row.entryDate || 0).getTime();
  };
  const rows = [
    ...motorRows.map((row) => ({ ...row.toObject(), source: 'register' as const })),
    ...nonMotorRows.map((row) => mapNonMotor(row)),
  ].sort((a, b) => addedAt(b) - addedAt(a));
  sendData(res, rows.slice(0, 500));
});

export const listPolicyRegisterReport = asyncHandler(async (req, res) => {
  const from = reportDay(req.query.from, false);
  const to = reportDay(req.query.to, true);
  const rows = await registerRows(from, to, 5000);
  rows.sort((a, b) => new Date(a.entryDate || 0).getTime() - new Date(b.entryDate || 0).getTime());
  sendData(res, rows);
});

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
  const incentiveSales = resolveUnSalesCodes(settings.unSalesPersons, settings.unSalesIncentiveRates);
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

export const listUnSalesIncentivePolicies = asyncHandler(async (req, res) => {
  const year = Number(req.query.year);
  const month = Number(req.query.month);
  const requestedSales = typeof req.query.sales === 'string' ? req.query.sales.trim() : '';
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new AppError(400, 'Choose a year and month.');
  }
  const settings = await ensureSettings();
  const incentiveSales = resolveUnSalesCodes(settings.unSalesPersons, settings.unSalesIncentiveRates);
  const sales = requestedSales ? incentiveSales.find((name) => name.toLowerCase() === requestedSales.toLowerCase()) : '';
  if (requestedSales && !sales) throw new AppError(400, 'Choose a UN sales code.');
  const rates = new Map<string, { exRcc: number; rcc: number; tc: number }>();
  for (const rate of settings.unSalesIncentiveRates || []) {
    rates.set(`${rate.salesCode}|${rate.product}`, { exRcc: rate.exRcc || 0, rcc: rate.rcc || 0, tc: rate.tc || 0 });
  }
  const endDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (value: number) => String(value).padStart(2, '0');
  const rows = await registerRows(reportDay(`${year}-${pad(month)}-01`, false), reportDay(`${year}-${pad(month)}-${pad(endDay)}`, true), 5000);
  const policies = rows.flatMap((row) => {
    const person = incentiveSales.find((name) => name.toLowerCase() === (row.unSalesPerson || '').trim().toLowerCase());
    const debit = row.entryDate ? new Date(row.entryDate) : null;
    if (!person || (sales && person !== sales) || !debit || Number.isNaN(debit.getTime())) return [];
    if (debit.getUTCFullYear() !== year || debit.getUTCMonth() + 1 !== month) return [];
    const product = incentiveProduct(row.product);
    const rate = product ? rates.get(`${person}|${product}`) : undefined;
    const incentiveEx = rate ? incentivePercent(row.premiumNet || 0, rate.exRcc) : 0;
    const incentiveRcc = rate ? incentivePercent(row.premiumRcc || 0, rate.rcc) : 0;
    const incentiveTc = rate ? incentivePercent(row.premiumTc || 0, rate.tc) : 0;
    return [{
      _id: String(row._id),
      entryDate: debit.toISOString(),
      debitNoteNo: row.debitNoteNo || '',
      policyNumber: row.policyNumber || '',
      product: row.product || '',
      customerName: row.customerName || '',
      vehicleNumber: row.vehicleNumber || '',
      sumInsured: row.sumInsured || 0,
      premiumNet: row.premiumNet || 0,
      premiumRcc: row.premiumRcc || 0,
      premiumTc: row.premiumTc || 0,
      insuranceCompany: row.insuranceCompany || '',
      branch: row.branch || '',
      unSalesPerson: person,
      incentiveEx,
      incentiveRcc,
      incentiveTc,
      incentiveTotal: roundMoney(incentiveEx + incentiveRcc + incentiveTc),
    }];
  }).sort((left, right) => left.entryDate.localeCompare(right.entryDate) || left.policyNumber.localeCompare(right.policyNumber));
  sendData(res, { year, month, salesCode: sales || '', policies });
});

export const listUnSalesCodes = asyncHandler(async (_req, res) => {
  const settings = await ensureSettings();
  sendData(res, resolveUnSalesCodes(settings.unSalesPersons, settings.unSalesIncentiveRates));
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

function debitNoteConflict() {
  throw new AppError(409, 'This debit note no already exists.', [{ field: 'debitNoteNo', message: 'Already exists.' }]);
}

export const checkDebitNoteNo = asyncHandler(async (req, res) => {
  const number = typeof req.query.number === 'string' ? req.query.number : '';
  const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId : '';
  const source = req.query.source === 'non-motor' ? 'non-motor' : 'register';
  const taken = await debitNoteTaken(number, excludeId ? { id: excludeId, source } : undefined);
  sendData(res, { available: !taken });
});

function checkFields(checked: boolean, name?: string) {
  return {
    supervisorChecked: checked,
    supervisorCheckedAt: checked ? new Date() : null,
    supervisorCheckedBy: checked ? (name || '') : '',
  };
}

export const markPolicyRegisterChecked = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const row = await PolicyRegister.findByIdAndUpdate(id, checkFields(Boolean(req.body.checked), req.admin?.name), { new: true, runValidators: true });
  if (!row) throw new AppError(404, 'Registered policy not found.');
  await recordAudit(req, row.supervisorChecked ? 'policy_register_checked' : 'policy_register_unchecked', 'policy-register', row.id);
  sendData(res, {
    supervisorChecked: row.supervisorChecked,
    supervisorCheckedAt: row.supervisorCheckedAt,
    supervisorCheckedBy: row.supervisorCheckedBy,
  }, row.supervisorChecked ? 'Policy marked as checked.' : 'Policy check removed.');
});

export const createPolicyRegister = asyncHandler(async (req, res) => {
  if (await debitNoteTaken(req.body.debitNoteNo || '')) debitNoteConflict();
  const row = await PolicyRegister.create(req.body);
  await recordAudit(req, 'policy_register_create', 'policy-register', row.id);
  sendData(res, row, 'Policy registered.', 201);
});

export const updatePolicyRegister = asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  if (await debitNoteTaken(req.body.debitNoteNo || '', { id, source: 'register' })) debitNoteConflict();
  const row = await PolicyRegister.findByIdAndUpdate(id, { ...req.body, ...checkFields(false) }, { new: true, runValidators: true });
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
