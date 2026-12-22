import { useEffect, useRef, useState, type FormEvent } from 'react';
import { insurerPartners } from '../../content/insurerPartners';
import { quotationInsurerName } from '../../content/motorQuotation';
import { defaultUnSalesCodes, fetchUnSalesCodes } from '../../content/unSalesCodes';
import { api, getErrorMessage, getFieldErrors } from '../../services/api';

type PolicyStatus = 'ren' | 'new' | 'refund' | 'additional';

const statusOptions: { value: PolicyStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'ren', label: 'Ren' },
  { value: 'refund', label: 'Refund' },
  { value: 'additional', label: 'Additional' },
];

type RegisteredPolicy = {
  _id: string;
  source?: 'register' | 'non-motor';
  entryDate: string;
  riskDate: string;
  renewalDate?: string | null;
  debitNoteNo: string;
  customerName: string;
  postalAddress: string;
  locationAddress?: string;
  sumInsured: number;
  policyNumber: string;
  product?: string;
  vehicleNumber?: string;
  deptVehicleNo?: string;
  premiumNet: number;
  premiumRcc: number;
  premiumTc: number;
  premiumIncludingTax: number;
  netCommissionRate?: number;
  rccCommissionRate?: number;
  tcCommissionRate?: number;
  basicCommission: number;
  rccCommission: number;
  tcCommission: number;
  receivedExCommission?: number | null;
  receivedRccCommission?: number | null;
  receivedTcCommission?: number | null;
  paidAmount?: number | null;
  dueAmount?: number | null;
  insuranceCompany: string;
  branch?: string;
  salesPerson: string;
  agentCode: string;
  special: PolicyStatus;
  telephone: string;
  unSalesPerson: string;
  commissionReceived?: boolean;
  commissionReference?: string;
  commissionReceivedDate?: string | null;
  supervisorChecked?: boolean;
  supervisorCheckedAt?: string | null;
  supervisorCheckedBy?: string;
};

type FormState = {
  entryDate: string;
  riskDate: string;
  debitNoteNo: string;
  customerName: string;
  postalAddress: string;
  locationAddress: string;
  sumInsured: string;
  policyNumber: string;
  product: string;
  renewalDate: string;
  vehicleNumber: string;
  deptVehicleNo: string;
  premiumNet: string;
  premiumRcc: string;
  premiumTc: string;
  premiumIncludingTax: string;
  netCommissionRate: string;
  rccCommissionRate: string;
  tcCommissionRate: string;
  receivedExCommission: string;
  receivedRccCommission: string;
  receivedTcCommission: string;
  paidAmount: string;
  dueAmount: string;
  insuranceCompany: string;
  branch: string;
  salesPerson: string;
  agentCode: string;
  special: PolicyStatus;
  telephone: string;
  unSalesPerson: string;
  commissionReceived: boolean;
  commissionReference: string;
  commissionReceivedDate: string;
};

const blank: FormState = {
  entryDate: '',
  riskDate: '',
  debitNoteNo: '',
  customerName: '',
  postalAddress: '',
  locationAddress: '',
  sumInsured: '',
  policyNumber: '',
  product: '',
  renewalDate: '',
  vehicleNumber: '',
  deptVehicleNo: '',
  premiumNet: '',
  premiumRcc: '',
  premiumTc: '',
  premiumIncludingTax: '',
  netCommissionRate: '13',
  rccCommissionRate: '5',
  tcCommissionRate: '5',
  receivedExCommission: '',
  receivedRccCommission: '',
  receivedTcCommission: '',
  paidAmount: '',
  dueAmount: '',
  insuranceCompany: '',
  branch: '',
  salesPerson: '',
  agentCode: '',
  special: 'new',
  telephone: '',
  unSalesPerson: '',
  commissionReceived: false,
  commissionReference: '',
  commissionReceivedDate: '',
};

const productOptions = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'];
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const insurerOptions = [...new Set(insurerPartners.map((item) => quotationInsurerName(item.name)))];
const ceylincoBranches = ['MH', 'BP', 'MM', 'BM', 'MO', 'HO', 'WD', 'PD'];

function isCeylinco(name: string) {
  return /ceylinco/i.test(name);
}

const requiredFields: (keyof FormState)[] = [
  'entryDate', 'riskDate', 'customerName', 'sumInsured', 'policyNumber', 'product', 'premiumNet', 'premiumIncludingTax', 'insuranceCompany',
];

const amountFields = ['sumInsured', 'premiumNet', 'premiumRcc', 'premiumTc', 'premiumIncludingTax', 'receivedExCommission', 'receivedRccCommission', 'receivedTcCommission', 'paidAmount', 'dueAmount'] as const;
const rateFields = ['netCommissionRate', 'rccCommissionRate', 'tcCommissionRate'] as const;

function day(value: string) {
  return value ? value.slice(0, 10) : '';
}

function money(value: number) {
  return new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);
}

function amount(value: string) {
  const cleaned = value.trim().replace(/,/g, '').replace(/^(?:rs\.?|lkr)\s*/i, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

function commission(value: string, rate: number) {
  const parsed = amount(value);
  if (parsed == null) return '0.00';
  if (Number.isNaN(parsed)) return '—';
  return money(Math.round((Math.round(parsed * 100) * rate) / 100) / 100);
}

function rateNumber(value: string) {
  const cleaned = value.trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

function validate(values: FormState) {
  const errors: Partial<Record<keyof FormState, string>> = {};
  for (const key of requiredFields) {
    const value = values[key];
    if (typeof value !== 'string' || !value.trim()) errors[key] = 'This field is required.';
  }
  if (!statusOptions.some((option) => option.value === values.special)) errors.special = 'Choose a policy status.';
  for (const key of amountFields) {
    if (errors[key]) continue;
    const parsed = amount(values[key]);
    const optional = key === 'premiumRcc' || key === 'premiumTc' || key === 'receivedExCommission' || key === 'receivedRccCommission' || key === 'receivedTcCommission' || key === 'paidAmount' || key === 'dueAmount';
    if (parsed == null) {
      if (!optional) errors[key] = 'This field is required.';
    } else if (Number.isNaN(parsed)) errors[key] = 'Enter a valid amount.';
    else if (parsed > 1_000_000_000) errors[key] = 'Amount is too large.';
  }
  for (const key of rateFields) {
    const parsed = rateNumber(values[key]);
    if (parsed == null) errors[key] = 'Enter a rate.';
    else if (Number.isNaN(parsed)) errors[key] = 'Enter a valid rate.';
    else if (parsed > 100) errors[key] = 'Enter a rate up to 100.';
  }
  if (!errors.telephone && values.telephone.trim() && !/^\+?[0-9]{9,15}$/.test(values.telephone.replace(/[\s()-]/g, ''))) {
    errors.telephone = 'Enter a valid telephone number.';
  }
  if (isCeylinco(values.insuranceCompany) && !ceylincoBranches.includes(values.branch)) {
    errors.branch = 'Choose a branch.';
  }
  return errors;
}

function toForm(row: RegisteredPolicy): FormState {
  return {
    entryDate: day(row.entryDate),
    riskDate: day(row.riskDate),
    debitNoteNo: row.debitNoteNo || '',
    customerName: row.customerName,
    postalAddress: row.postalAddress || '',
    locationAddress: row.locationAddress || '',
    sumInsured: String(row.sumInsured ?? ''),
    policyNumber: row.policyNumber,
    product: row.product || '',
    renewalDate: day(row.renewalDate || ''),
    vehicleNumber: row.vehicleNumber || '',
    deptVehicleNo: row.deptVehicleNo || '',
    premiumNet: String(row.premiumNet ?? ''),
    premiumRcc: String(row.premiumRcc ?? ''),
    premiumTc: String(row.premiumTc ?? ''),
    premiumIncludingTax: String(row.premiumIncludingTax ?? ''),
    netCommissionRate: String(row.netCommissionRate ?? 13),
    rccCommissionRate: String(row.rccCommissionRate ?? 5),
    tcCommissionRate: String(row.tcCommissionRate ?? 5),
    receivedExCommission: row.receivedExCommission == null ? '' : String(row.receivedExCommission),
    receivedRccCommission: row.receivedRccCommission == null ? '' : String(row.receivedRccCommission),
    receivedTcCommission: row.receivedTcCommission == null ? '' : String(row.receivedTcCommission),
    paidAmount: row.paidAmount == null ? '' : String(row.paidAmount),
    dueAmount: row.dueAmount == null ? '' : String(row.dueAmount),
    insuranceCompany: row.insuranceCompany || '',
    branch: row.branch || '',
    salesPerson: row.salesPerson || '',
    agentCode: row.agentCode || '',
    special: row.special,
    telephone: row.telephone || '',
    unSalesPerson: row.unSalesPerson || '',
    commissionReceived: row.commissionReceived === true,
    commissionReference: row.commissionReference || '',
    commissionReceivedDate: day(row.commissionReceivedDate || ''),
  };
}

function statusText(value: PolicyStatus) {
  return statusOptions.find((option) => option.value === value)?.label || value;
}

function shownMoney(value: number | null | undefined) {
  if (value == null) return '—';
  return money(value);
}

export function PolicyRegisterSection() {
  const [rows, setRows] = useState<RegisteredPolicy[]>([]);
  const [search, setSearch] = useState('');
  const [checked, setChecked] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [form, setForm] = useState<FormState>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingSource, setEditingSource] = useState<'register' | 'non-motor'>('register');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [unSalesOptions, setUnSalesOptions] = useState<string[]>(defaultUnSalesCodes);
  const [debitNoteStatus, setDebitNoteStatus] = useState<'' | 'checking' | 'available' | 'taken'>('');
  const debitNoteQuery = useRef('');

  function load() {
    return api.get('/policy-registers', { params: { search, month, year, checked } }).then((response) => setRows(response.data.data));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      api.get('/policy-registers', { params: { search, month, year, checked } })
        .then((response) => setRows(response.data.data))
        .catch(() => setError('Registered policies could not be loaded.'));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, month, year, checked]);

  useEffect(() => {
    let active = true;
    const loadCodes = () => {
      fetchUnSalesCodes()
        .then((names) => {
          if (active && names.length > 0) setUnSalesOptions(names);
        })
        .catch(() => undefined);
    };
    loadCodes();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadCodes();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', loadCodes);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', loadCodes);
    };
  }, [showForm]);

  useEffect(() => {
    const number = form.debitNoteNo.trim();
    if (!showForm || !number) {
      setDebitNoteStatus('');
      return;
    }
    debitNoteQuery.current = number;
    setDebitNoteStatus('checking');
    const timer = window.setTimeout(() => {
      api.get('/policy-registers/debit-note', { params: { number, excludeId: editingId || '', source: editingSource } })
        .then((response) => {
          if (debitNoteQuery.current.toLowerCase() !== number.toLowerCase()) return;
          setDebitNoteStatus(response.data.data.available ? 'available' : 'taken');
        })
        .catch(() => {
          if (debitNoteQuery.current.toLowerCase() === number.toLowerCase()) setDebitNoteStatus('');
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [form.debitNoteNo, showForm, editingId, editingSource]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function startAdd() {
    setEditingId(null);
    setEditingSource('register');
    setForm(blank);
    setError('');
    setFieldErrors({});
    setShowForm(true);
  }

  function changeInsurer(value: string) {
    setForm((current) => ({ ...current, insuranceCompany: value, branch: isCeylinco(value) ? current.branch : '' }));
    setFieldErrors((current) => {
      if (!current.insuranceCompany && !current.branch) return current;
      const next = { ...current };
      delete next.insuranceCompany;
      if (!isCeylinco(value)) delete next.branch;
      return next;
    });
  }

  function openRow(row: RegisteredPolicy) {
    setEditingId(row._id);
    setEditingSource(row.source === 'non-motor' ? 'non-motor' : 'register');
    setForm(toForm(row));
    setFieldErrors({});
    setShowForm(true);
  }

  function nonMotorBody(values: FormState) {
    return {
      debitDate: values.entryDate,
      riskDate: values.riskDate,
      renewalDate: values.renewalDate,
      debitNoteNo: values.debitNoteNo,
      customerName: values.customerName,
      postalAddress: values.postalAddress,
      locationAddress: values.locationAddress,
      sumInsured: values.sumInsured,
      policyNumber: values.policyNumber,
      product: values.product,
      vehicleNumber: values.vehicleNumber,
      deptVehicleNo: values.deptVehicleNo,
      premiumExRccTc: values.premiumNet,
      premiumRcc: values.premiumRcc,
      premiumTc: values.premiumTc,
      premiumIncludingTax: values.premiumIncludingTax,
      exCommissionRate: values.netCommissionRate,
      rccCommissionRate: values.rccCommissionRate,
      tcCommissionRate: values.tcCommissionRate,
      receivedExCommission: values.receivedExCommission,
      receivedRccCommission: values.receivedRccCommission,
      receivedTcCommission: values.receivedTcCommission,
      paidAmount: values.paidAmount,
      dueAmount: values.dueAmount,
      insuranceCompany: values.insuranceCompany,
      branch: isCeylinco(values.insuranceCompany) ? values.branch : '',
      salesPerson: values.salesPerson,
      agentCode: values.agentCode,
      special: values.special,
      telephone: values.telephone,
      unSalesPerson: values.unSalesPerson,
      commissionReceived: values.commissionReceived,
      commissionReference: values.commissionReference,
      commissionReceivedDate: values.commissionReceivedDate,
    };
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const found = validate(form);
    if (form.debitNoteNo.trim() && debitNoteStatus === 'taken') found.debitNoteNo = 'Already exists.';
    if (Object.keys(found).length > 0) {
      setFieldErrors(found);
      setError('Please check the highlighted information and try again.');
      return;
    }
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      if (editingId && editingSource === 'non-motor') await api.patch(`/non-motor-policy-registers/${editingId}`, nonMotorBody(form));
      else if (editingId) await api.patch(`/policy-registers/${editingId}`, form);
      else await api.post('/policy-registers', form);
      setShowForm(false);
      setForm(blank);
      setEditingId(null);
      await load();
    } catch (saveError) {
      const nextErrors: Partial<Record<keyof FormState, string>> = {};
      for (const item of getFieldErrors(saveError)) {
        if (item.field in form) nextErrors[item.field as keyof FormState] = item.message;
      }
      setFieldErrors(nextErrors);
      setError(getErrorMessage(saveError, 'The policy could not be registered.'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleCheck(row: RegisteredPolicy) {
    const next = !row.supervisorChecked;
    setCheckingId(row._id);
    setError('');
    try {
      const path = row.source === 'non-motor' ? `/non-motor-policy-registers/${row._id}/check` : `/policy-registers/${row._id}/check`;
      const response = await api.patch(path, { checked: next });
      const saved = response.data.data as Pick<RegisteredPolicy, 'supervisorChecked' | 'supervisorCheckedAt' | 'supervisorCheckedBy'>;
      const hide = (checked === 'checked' && !saved.supervisorChecked) || (checked === 'unchecked' && saved.supervisorChecked);
      setRows((current) => current.flatMap((item) => {
        if (item._id !== row._id || (item.source || 'register') !== (row.source || 'register')) return [item];
        return hide ? [] : [{ ...item, ...saved }];
      }));
    } catch (checkError) {
      setError(getErrorMessage(checkError, 'The policy check could not be saved.'));
    } finally {
      setCheckingId(null);
    }
  }

  async function remove(row: RegisteredPolicy) {
    if (!window.confirm(`Delete registered policy ${row.policyNumber}?`)) return;
    setError('');
    try {
      await api.delete(row.source === 'non-motor' ? `/non-motor-policy-registers/${row._id}` : `/policy-registers/${row._id}`);
      if (editingId === row._id) {
        setShowForm(false);
        setEditingId(null);
      }
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'The registered policy could not be deleted.'));
    }
  }

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Policy register</h2>
        <button type="button" className="rounded-full bg-navy-900 px-4 py-2 text-sm font-semibold text-white" onClick={startAdd}>Register new policy</button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <input className="field" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search policy no, vehicle no, product, name, or debit note" aria-label="Search registered policies" />
        <label className="text-sm font-medium text-navy-900">Checked
          <select className="field mt-1.5" value={checked} onChange={(event) => setChecked(event.target.value)} aria-label="Filter by checked status">
            <option value="">All</option>
            <option value="checked">Checked</option>
            <option value="unchecked">Not checked</option>
          </select>
        </label>
        <label className="text-sm font-medium text-navy-900">Month
          <select className="field mt-1.5" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Filter by debit month">
            <option value="">All months</option>
            {monthNames.map((name, index) => <option key={name} value={String(index + 1)}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-navy-900">Year
          <input className="field mt-1.5" type="number" min={2000} max={2100} value={year} placeholder="All years" aria-label="Filter by debit year" onChange={(event) => setYear(event.target.value)} />
        </label>
      </div>
      {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}

      {showForm ? (
        <form id="policy-register-form" className="mt-5 grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-3" noValidate onSubmit={(event) => void save(event)}>
          <h3 className="sm:col-span-2 xl:col-span-3 text-lg font-bold">{editingId ? 'Edit registered policy' : 'Register new policy'}</h3>
          <Field name="entryDate" label="Debit date" type="date" value={form.entryDate} error={fieldErrors.entryDate} onChange={(value) => update('entryDate', value)} required />
          <Field name="riskDate" label="Risk date" type="date" value={form.riskDate} error={fieldErrors.riskDate} onChange={(value) => update('riskDate', value)} required />
          <Field name="renewalDate" label="Renewal date" type="date" value={form.renewalDate} error={fieldErrors.renewalDate} onChange={(value) => update('renewalDate', value)} />
          <Field name="debitNoteNo" label="Debit note no" value={form.debitNoteNo} error={fieldErrors.debitNoteNo} status={debitNoteStatus === 'available' ? 'Available' : debitNoteStatus === 'taken' ? 'Already exists' : debitNoteStatus === 'checking' ? 'Checking…' : ''} statusTone={debitNoteStatus === 'available' ? 'ok' : debitNoteStatus === 'taken' ? 'bad' : 'muted'} onChange={(value) => update('debitNoteNo', value)} />
          <Field name="policyNumber" label="Policy no" value={form.policyNumber} error={fieldErrors.policyNumber} onChange={(value) => update('policyNumber', value)} required />
          <Field name="vehicleNumber" label="Vehicle no" value={form.vehicleNumber} error={fieldErrors.vehicleNumber} onChange={(value) => update('vehicleNumber', value)} />
          <label className="text-sm font-medium text-navy-900">Product code
            <select className="field mt-1.5" value={form.product} aria-invalid={fieldErrors.product ? true : undefined} onChange={(event) => update('product', event.target.value)}>
              <option value="">Select product</option>
              {productOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              {form.product && !productOptions.includes(form.product) ? <option value={form.product}>{form.product}</option> : null}
            </select>
            {fieldErrors.product ? <span className="mt-1 block text-sm text-red-700">{fieldErrors.product}</span> : null}
          </label>
          <label className="text-sm font-medium text-navy-900">Status
            <select className="field mt-1.5" value={form.special} aria-invalid={fieldErrors.special ? true : undefined} onChange={(event) => update('special', event.target.value as PolicyStatus)}>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            {fieldErrors.special ? <span className="mt-1 block text-sm text-red-700">{fieldErrors.special}</span> : null}
          </label>
          <Field name="customerName" label="Insured name" value={form.customerName} error={fieldErrors.customerName} onChange={(value) => update('customerName', value)} required />
          <label className="text-sm font-medium text-navy-900 sm:col-span-2">Postal address
            <textarea className="field mt-1.5" rows={2} value={form.postalAddress} onChange={(event) => update('postalAddress', event.target.value)} />
          </label>
          <label className="text-sm font-medium text-navy-900 sm:col-span-2">Location address
            <textarea className="field mt-1.5" rows={2} value={form.locationAddress} onChange={(event) => update('locationAddress', event.target.value)} />
          </label>
          <Field name="sumInsured" label="Sum insured" value={form.sumInsured} error={fieldErrors.sumInsured} inputMode="decimal" onChange={(value) => update('sumInsured', value)} required />
          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 xl:col-span-3 xl:grid-cols-4">
            <legend className="px-1 text-sm font-semibold text-navy-900">Premium</legend>
            <Field name="premiumNet" label="EX RCC/TC" title="Premium EX RCC/TC" value={form.premiumNet} error={fieldErrors.premiumNet} inputMode="decimal" onChange={(value) => update('premiumNet', value)} required />
            <Field name="premiumRcc" label="RCC" title="Premium RCC" value={form.premiumRcc} error={fieldErrors.premiumRcc} inputMode="decimal" onChange={(value) => update('premiumRcc', value)} />
            <Field name="premiumTc" label="TC" title="Premium TC" value={form.premiumTc} error={fieldErrors.premiumTc} inputMode="decimal" onChange={(value) => update('premiumTc', value)} />
            <Field name="premiumIncludingTax" label="Incl. tax" title="Premium incl. tax" value={form.premiumIncludingTax} error={fieldErrors.premiumIncludingTax} inputMode="decimal" onChange={(value) => update('premiumIncludingTax', value)} required />
          </fieldset>
          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 xl:col-span-3 xl:grid-cols-3">
            <legend className="cursor-help px-1 text-sm font-semibold text-navy-900" title="Provided incentive">Prov. inc.</legend>
            <Field name="netCommissionRate" label="EX RCC/TC %" title="Provided incentive EX RCC/TC rate" value={form.netCommissionRate} error={fieldErrors.netCommissionRate} inputMode="decimal" onChange={(value) => update('netCommissionRate', value)} required />
            <Field name="rccCommissionRate" label="RCC %" title="Provided incentive RCC rate" value={form.rccCommissionRate} error={fieldErrors.rccCommissionRate} inputMode="decimal" onChange={(value) => update('rccCommissionRate', value)} required />
            <Field name="tcCommissionRate" label="TC %" title="Provided incentive TC rate" value={form.tcCommissionRate} error={fieldErrors.tcCommissionRate} inputMode="decimal" onChange={(value) => update('tcCommissionRate', value)} required />
            <Readout label="EX RCC/TC" title="Provided incentive EX RCC/TC" value={commission(form.premiumNet, rateNumber(form.netCommissionRate) || 0)} />
            <Readout label="RCC" title="Provided incentive RCC" value={commission(form.premiumRcc, rateNumber(form.rccCommissionRate) || 0)} />
            <Readout label="TC" title="Provided incentive TC" value={commission(form.premiumTc, rateNumber(form.tcCommissionRate) || 0)} />
          </fieldset>
          <label className="text-sm font-medium text-navy-900">Insurance company
            <select className="field mt-1.5" value={form.insuranceCompany} aria-invalid={fieldErrors.insuranceCompany ? true : undefined} onChange={(event) => changeInsurer(event.target.value)}>
              <option value="">Select insurer</option>
              {insurerOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              {form.insuranceCompany && !insurerOptions.includes(form.insuranceCompany) ? <option value={form.insuranceCompany}>{form.insuranceCompany}</option> : null}
            </select>
            {fieldErrors.insuranceCompany ? <span className="mt-1 block text-sm text-red-700">{fieldErrors.insuranceCompany}</span> : null}
          </label>
          {isCeylinco(form.insuranceCompany) ? (
            <label className="text-sm font-medium text-navy-900">Branch
              <select className="field mt-1.5" value={form.branch} aria-invalid={fieldErrors.branch ? true : undefined} onChange={(event) => update('branch', event.target.value)}>
                <option value="">Select branch</option>
                {ceylincoBranches.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
              {fieldErrors.branch ? <span className="mt-1 block text-sm text-red-700">{fieldErrors.branch}</span> : null}
            </label>
          ) : null}
          <Field name="salesPerson" label="Sales person (insurance company)" value={form.salesPerson} error={fieldErrors.salesPerson} onChange={(value) => update('salesPerson', value)} />
          <Field name="agentCode" label="Broker code" value={form.agentCode} error={fieldErrors.agentCode} onChange={(value) => update('agentCode', value)} />
          <label className="text-sm font-medium text-navy-900">UN sales code
            <select className="field mt-1.5" value={form.unSalesPerson} aria-invalid={fieldErrors.unSalesPerson ? true : undefined} onChange={(event) => update('unSalesPerson', event.target.value)}>
              <option value="">Select UN sales code</option>
              {unSalesOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              {form.unSalesPerson && !unSalesOptions.includes(form.unSalesPerson) ? <option value={form.unSalesPerson}>{form.unSalesPerson}</option> : null}
            </select>
            {fieldErrors.unSalesPerson ? <span className="mt-1 block text-sm text-red-700">{fieldErrors.unSalesPerson}</span> : null}
          </label>
          <Field name="telephone" label="Contact no" value={form.telephone} error={fieldErrors.telephone} onChange={(value) => update('telephone', value)} />
          <Field name="commissionReference" label="NIC or BR no" value={form.commissionReference} error={fieldErrors.commissionReference} onChange={(value) => update('commissionReference', value)} />
          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 xl:col-span-3 xl:grid-cols-4">
            <legend className="cursor-help px-1 text-sm font-semibold text-navy-900" title="Received incentive">Rec. inc.</legend>
            <Field name="receivedExCommission" label="EX RCC/TC" title="Received incentive EX RCC/TC" value={form.receivedExCommission} error={fieldErrors.receivedExCommission} inputMode="decimal" onChange={(value) => update('receivedExCommission', value)} />
            <Field name="receivedRccCommission" label="RCC" title="Received incentive RCC" value={form.receivedRccCommission} error={fieldErrors.receivedRccCommission} inputMode="decimal" onChange={(value) => update('receivedRccCommission', value)} />
            <Field name="receivedTcCommission" label="TC" title="Received incentive TC" value={form.receivedTcCommission} error={fieldErrors.receivedTcCommission} inputMode="decimal" onChange={(value) => update('receivedTcCommission', value)} />
            <Field name="commissionReceivedDate" label="Rec. date" title="Received date" type="date" value={form.commissionReceivedDate} error={fieldErrors.commissionReceivedDate} onChange={(value) => update('commissionReceivedDate', value)} />
          </fieldset>
          <div className="flex gap-3 sm:col-span-2 xl:col-span-3">
            <button type="submit" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-navy-950 disabled:opacity-60" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save policy'}</button>
            <button type="button" className="rounded-full border px-4 py-2 text-sm font-semibold" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      ) : null}

      <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-[160rem] w-full text-left text-sm">
          <thead className="bg-navy-900 text-white">
            <tr>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Debit/Credit date</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Risk date</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Renewal date</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Debit/Credit note no</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Policy no</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Vehicle no</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Product code</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Status</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Insured name</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Postal address</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Location address</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Sum insured</th>
              <th colSpan={4} className="whitespace-nowrap px-3 py-2 text-center font-semibold">Premium</th>
              <th colSpan={3} title="Provided incentive" className="cursor-help whitespace-nowrap px-3 py-2 text-center font-semibold">Prov. inc.</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Insurance company</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Branch</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Sales person</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Broker code</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">UN sales code</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Contact no</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">NIC or BR no</th>
              <th colSpan={4} title="Received incentive" className="cursor-help whitespace-nowrap px-3 py-2 text-center font-semibold">Rec. inc.</th>
              <th rowSpan={2} className="whitespace-nowrap px-3 py-2 font-semibold">Actions</th>
            </tr>
            <tr>
              {[
                { label: 'EX RCC/TC', title: 'Premium EX RCC/TC' },
                { label: 'RCC', title: 'Premium RCC' },
                { label: 'TC', title: 'Premium TC' },
                { label: 'Incl. tax', title: 'Premium incl. tax' },
                { label: 'EX RCC/TC', title: 'Provided incentive EX RCC/TC' },
                { label: 'RCC', title: 'Provided incentive RCC' },
                { label: 'TC', title: 'Provided incentive TC' },
                { label: 'EX RCC/TC', title: 'Received incentive EX RCC/TC' },
                { label: 'RCC', title: 'Received incentive RCC' },
                { label: 'TC', title: 'Received incentive TC' },
                { label: 'Rec. date', title: 'Received date' },
              ].map((heading) => (
                <th key={heading.title} title={heading.title} className="cursor-help whitespace-nowrap px-3 py-2 font-semibold">{heading.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="px-3 py-4 text-slate-600" colSpan={31}>{search || checked || month || year ? 'No registered policies match this filter.' : 'No registered policies yet.'}</td></tr>
            ) : rows.map((row) => (
              <tr key={`${row.source || 'register'}-${row._id}`} className="border-t border-slate-200 align-top">
                <td className="whitespace-nowrap px-3 py-2">{day(row.entryDate)}</td>
                <td className="whitespace-nowrap px-3 py-2">{day(row.riskDate)}</td>
                <td className="whitespace-nowrap px-3 py-2">{day(row.renewalDate || '')}</td>
                <td className="px-3 py-2">{row.debitNoteNo}</td>
                <td className="whitespace-nowrap px-3 py-2 font-semibold">{row.policyNumber}</td>
                <td className="whitespace-nowrap px-3 py-2">{row.vehicleNumber}</td>
                <td className="px-3 py-2">{row.product}</td>
                <td className="whitespace-nowrap px-3 py-2">{statusText(row.special)}</td>
                <td className="px-3 py-2">{row.customerName}</td>
                <td className="max-w-48 px-3 py-2"><AddressText value={row.postalAddress} /></td>
                <td className="max-w-48 px-3 py-2"><AddressText value={row.locationAddress} /></td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.sumInsured)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.premiumNet)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.premiumRcc)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.premiumTc)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.premiumIncludingTax)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.basicCommission)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.rccCommission)}</td>
                <td className="whitespace-nowrap px-3 py-2">{money(row.tcCommission)}</td>
                <td className="px-3 py-2">{row.insuranceCompany}</td>
                <td className="whitespace-nowrap px-3 py-2">{row.branch}</td>
                <td className="px-3 py-2">{row.salesPerson}</td>
                <td className="px-3 py-2">{row.agentCode}</td>
                <td className="px-3 py-2">{row.unSalesPerson}</td>
                <td className="whitespace-nowrap px-3 py-2">{row.telephone}</td>
                <td className="px-3 py-2">{row.commissionReference}</td>
                <td className="whitespace-nowrap px-3 py-2">{shownMoney(row.receivedExCommission)}</td>
                <td className="whitespace-nowrap px-3 py-2">{shownMoney(row.receivedRccCommission)}</td>
                <td className="whitespace-nowrap px-3 py-2">{shownMoney(row.receivedTcCommission)}</td>
                <td className="whitespace-nowrap px-3 py-2">{day(row.commissionReceivedDate || '')}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  <button
                    type="button"
                    className={`mr-3 inline-flex items-center gap-1.5 font-semibold disabled:opacity-60 ${row.supervisorChecked ? 'text-green-700' : 'text-navy-900'}`}
                    aria-pressed={Boolean(row.supervisorChecked)}
                    aria-label={row.supervisorChecked ? `Checked ${row.policyNumber}` : `Mark ${row.policyNumber} as checked`}
                    title={row.supervisorChecked ? `Checked${row.supervisorCheckedBy ? ` by ${row.supervisorCheckedBy}` : ''}${row.supervisorCheckedAt ? ` on ${day(row.supervisorCheckedAt)}` : ''}` : 'Mark this policy as checked by a supervisor'}
                    disabled={checkingId === row._id}
                    onClick={() => void toggleCheck(row)}
                  >
                    <span className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] leading-none ${row.supervisorChecked ? 'border-green-700 bg-green-700 text-white' : 'border-current'}`} aria-hidden="true">{row.supervisorChecked ? '✓' : ''}</span>
                    {row.supervisorChecked ? 'Checked' : 'Check'}
                  </button>
                  <button type="button" className="font-semibold text-navy-900 underline" onClick={() => openRow(row)}>Edit</button>
                  <button type="button" className="ml-3 font-semibold text-red-700 underline" onClick={() => void remove(row)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AddressText({ value }: { value?: string }) {
  const text = value || '';
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [text]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      if (open) return;
      setOverflows(node.scrollHeight > node.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, open]);

  if (!text) return null;
  return (
    <div>
      <p ref={ref} className={`w-48 whitespace-pre-wrap break-words ${open ? '' : 'line-clamp-3'}`}>{text}</p>
      {overflows ? (
        <button type="button" className="mt-1 font-semibold text-navy-900 underline" onClick={() => setOpen((current) => !current)}>{open ? 'See less' : 'See more'}</button>
      ) : null}
    </div>
  );
}

function Field({ name, label, title, value, onChange, type = 'text', required = false, error, inputMode, status, statusTone = 'muted' }: { name: string; label: string; title?: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; error?: string; inputMode?: 'decimal'; status?: string; statusTone?: 'ok' | 'bad' | 'muted' }) {
  const statusClass = statusTone === 'ok' ? 'text-green-700' : statusTone === 'bad' ? 'text-red-700' : 'text-slate-500';
  return (
    <label className={`text-sm font-medium text-navy-900${title ? ' cursor-help' : ''}`} title={title}>{label}
      <input id={name} className="field mt-1.5" type={type} inputMode={inputMode} value={value} required={required} aria-invalid={error || statusTone === 'bad' ? true : undefined} aria-describedby={error || status ? `${name}-error` : undefined} onChange={(event) => onChange(event.target.value)} />
      {status && !error ? <span id={`${name}-error`} className={`mt-1 block text-sm ${statusClass}`}>{status}</span> : null}
      {error ? <span id={`${name}-error`} className="mt-1 block text-sm text-red-700">{error}</span> : null}
    </label>
  );
}

function Readout({ label, title, value }: { label: string; title?: string; value: string }) {
  return (
    <div className={`text-sm font-medium text-navy-900${title ? ' cursor-help' : ''}`} title={title}>{label}
      <p className="field mt-1.5 bg-slate-100 text-navy-900">{value}</p>
    </div>
  );
}
