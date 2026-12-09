import { Fragment, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { canManageIncentives } from '../../content/incentiveAccess';
import { useAuth } from '../../context/AuthContext';
import { UnSalesIncentiveReport } from './UnSalesIncentiveReport';

type PolicyStatus = 'ren' | 'new' | 'refund' | 'additional';
type ReportId = 'motor' | 'non-motor' | 'ircsl-motor' | 'ircsl-non-motor' | 'quarterly' | 'incentive';
type SectionId = 'motor' | 'fire' | 'marine' | 'miscellaneous' | 'health';

type ReportRow = {
  _id: string;
  source?: string;
  entryDate: string;
  riskDate: string;
  renewalDate?: string | null;
  debitNoteNo?: string;
  customerName: string;
  postalAddress?: string;
  locationAddress?: string;
  sumInsured?: number;
  policyNumber: string;
  product?: string;
  vehicleNumber?: string;
  premiumNet?: number;
  premiumRcc?: number;
  premiumTc?: number;
  premiumIncludingTax?: number;
  basicCommission?: number;
  rccCommission?: number;
  tcCommission?: number;
  insuranceCompany?: string;
  branch?: string;
  salesPerson?: string;
  agentCode?: string;
  special?: PolicyStatus;
  telephone?: string;
  unSalesPerson?: string;
  commissionReference?: string;
  commissionReceivedDate?: string | null;
  receivedExCommission?: number | null;
  receivedRccCommission?: number | null;
  receivedTcCommission?: number | null;
};

type Column = {
  key: string;
  label: string;
  full?: string;
  money?: boolean;
  value: (row: ReportRow) => string;
  amount: (row: ReportRow) => number | null;
};

const reports: { id: ReportId; label: string }[] = [
  { id: 'motor', label: 'Motor' },
  { id: 'non-motor', label: 'Non-motor' },
  { id: 'ircsl-motor', label: 'IRCSL motor' },
  { id: 'ircsl-non-motor', label: 'IRCSL non-motor' },
  { id: 'quarterly', label: 'Quarterly returns' },
  { id: 'incentive', label: 'UN sales incentive' },
];

const companies: { id: string; label: string; match: RegExp }[] = [
  { id: 'slic', label: 'SLIC', match: /sri\s*lanka|\bslic\b/i },
  { id: 'fairfirst', label: 'Fairfirst', match: /fairfirst/i },
  { id: 'continental', label: 'Continental', match: /continental/i },
  { id: 'hnb', label: 'HNB', match: /\bhnb\b/i },
  { id: 'lolc', label: 'LOLC', match: /lolc/i },
  { id: 'allianz', label: 'Allianz', match: /allianz|alianz/i },
  { id: 'peoples', label: "People's", match: /people/i },
  { id: 'amana', label: 'Amana Takaful', match: /amana|takaful/i },
  { id: 'sanasa', label: 'Sanasa', match: /sanasa/i },
  { id: 'orient', label: 'Orient', match: /orient/i },
  { id: 'mbsl', label: 'MBSL', match: /mbsl/i },
  { id: 'coop', label: 'Coop', match: /co-?op|cooperative/i },
  { id: 'ceylinco', label: 'Ceylinco', match: /ceylinco/i },
];

const branches = ['MH', 'BP', 'MM', 'BM', 'MO', 'HO', 'WD', 'PD'];

const sections: { id: SectionId; label: string }[] = [
  { id: 'motor', label: 'Motor' },
  { id: 'fire', label: 'Fire' },
  { id: 'marine', label: 'Marine' },
  { id: 'miscellaneous', label: 'Miscellaneous' },
  { id: 'health', label: 'Health' },
];

const statusLabel: Record<PolicyStatus, string> = { new: 'New', ren: 'Ren', refund: 'Refund', additional: 'Additional' };

function day(value?: string | null) {
  return value ? value.slice(0, 10) : '';
}

function moneyText(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return '';
  return new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function text(value?: string | null) {
  return value || '';
}

function amountOf(value?: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const columns: Column[] = [
  { key: 'entryDate', label: 'Debit date', value: (row) => day(row.entryDate), amount: () => null },
  { key: 'riskDate', label: 'Risk date', value: (row) => day(row.riskDate), amount: () => null },
  { key: 'renewalDate', label: 'Renewal date', value: (row) => day(row.renewalDate), amount: () => null },
  { key: 'debitNoteNo', label: 'Debit note no', value: (row) => text(row.debitNoteNo), amount: () => null },
  { key: 'policyNumber', label: 'Policy no', value: (row) => text(row.policyNumber), amount: () => null },
  { key: 'vehicleNumber', label: 'Vehicle no', value: (row) => text(row.vehicleNumber), amount: () => null },
  { key: 'product', label: 'Product code', value: (row) => text(row.product), amount: () => null },
  { key: 'special', label: 'Status', value: (row) => (row.special ? statusLabel[row.special] || row.special : ''), amount: () => null },
  { key: 'customerName', label: 'Insured name', value: (row) => text(row.customerName), amount: () => null },
  { key: 'postalAddress', label: 'Postal address', value: (row) => text(row.postalAddress), amount: () => null },
  { key: 'locationAddress', label: 'Location address', value: (row) => text(row.locationAddress), amount: () => null },
  { key: 'sumInsured', label: 'Sum insured', money: true, value: (row) => moneyText(row.sumInsured), amount: (row) => amountOf(row.sumInsured) },
  { key: 'premiumNet', label: 'Prem. EX RCC/TC', full: 'Premium EX RCC/TC', money: true, value: (row) => moneyText(row.premiumNet), amount: (row) => amountOf(row.premiumNet) },
  { key: 'premiumRcc', label: 'Prem. RCC', full: 'Premium RCC', money: true, value: (row) => moneyText(row.premiumRcc), amount: (row) => amountOf(row.premiumRcc) },
  { key: 'premiumTc', label: 'Prem. TC', full: 'Premium TC', money: true, value: (row) => moneyText(row.premiumTc), amount: (row) => amountOf(row.premiumTc) },
  { key: 'premiumIncludingTax', label: 'Prem. incl. tax', full: 'Premium incl. tax', money: true, value: (row) => moneyText(row.premiumIncludingTax), amount: (row) => amountOf(row.premiumIncludingTax) },
  { key: 'basicCommission', label: 'Prov. inc. EX RCC/TC', full: 'Provided incentive EX RCC/TC', money: true, value: (row) => moneyText(row.basicCommission), amount: (row) => amountOf(row.basicCommission) },
  { key: 'rccCommission', label: 'Prov. inc. RCC', full: 'Provided incentive RCC', money: true, value: (row) => moneyText(row.rccCommission), amount: (row) => amountOf(row.rccCommission) },
  { key: 'tcCommission', label: 'Prov. inc. TC', full: 'Provided incentive TC', money: true, value: (row) => moneyText(row.tcCommission), amount: (row) => amountOf(row.tcCommission) },
  { key: 'insuranceCompany', label: 'Insurance company', value: (row) => text(row.insuranceCompany), amount: () => null },
  { key: 'branch', label: 'Branch', value: (row) => text(row.branch), amount: () => null },
  { key: 'salesPerson', label: 'Sales person', value: (row) => text(row.salesPerson), amount: () => null },
  { key: 'agentCode', label: 'Broker code', value: (row) => text(row.agentCode), amount: () => null },
  { key: 'unSalesPerson', label: 'UN sales code', value: (row) => text(row.unSalesPerson), amount: () => null },
  { key: 'telephone', label: 'Contact no', value: (row) => text(row.telephone), amount: () => null },
  { key: 'commissionReference', label: 'NIC or BR no', value: (row) => text(row.commissionReference), amount: () => null },
  { key: 'receivedExCommission', label: 'Rec. inc. EX RCC/TC', full: 'Received incentive EX RCC/TC', money: true, value: (row) => moneyText(row.receivedExCommission), amount: (row) => amountOf(row.receivedExCommission) },
  { key: 'receivedRccCommission', label: 'Rec. inc. RCC', full: 'Received incentive RCC', money: true, value: (row) => moneyText(row.receivedRccCommission), amount: (row) => amountOf(row.receivedRccCommission) },
  { key: 'receivedTcCommission', label: 'Rec. inc. TC', full: 'Received incentive TC', money: true, value: (row) => moneyText(row.receivedTcCommission), amount: (row) => amountOf(row.receivedTcCommission) },
  { key: 'commissionReceivedDate', label: 'Rec. date', full: 'Received date', value: (row) => day(row.commissionReceivedDate), amount: () => null },
];

const quarterlyKeys = ['entryDate', 'debitNoteNo', 'insuranceCompany', 'customerName', 'policyNumber', 'vehicleNumber', 'sumInsured', 'premiumNet', 'premiumRcc', 'premiumTc', 'basicCommission', 'rccCommission', 'tcCommission'];

function columnsFor(report: ReportId, section?: SectionId) {
  if (report === 'quarterly') {
    const keys = section === 'motor' ? quarterlyKeys : quarterlyKeys.filter((key) => key !== 'vehicleNumber');
    return keys.map((key) => columns.find((column) => column.key === key)).filter((column): column is Column => Boolean(column));
  }
  const omit = new Set<string>();
  if (report === 'motor' || report === 'ircsl-motor') omit.add('locationAddress');
  if (report === 'non-motor' || report === 'ircsl-non-motor') omit.add('vehicleNumber');
  if (report === 'ircsl-motor' || report === 'ircsl-non-motor') omit.add('unSalesPerson');
  return columns.filter((column) => !omit.has(column.key));
}

function companyRank(name?: string) {
  const index = companies.findIndex((company) => company.match.test(name || ''));
  return index === -1 ? companies.length : index;
}

function branchRank(code?: string) {
  const index = branches.indexOf((code || '').toUpperCase());
  return index === -1 ? branches.length : index;
}

function productSection(product?: string): SectionId | 'other' {
  const value = (product || '').trim().toLowerCase();
  if (value === 'motor') return 'motor';
  if (value === 'fire') return 'fire';
  if (value === 'marine') return 'marine';
  if (value === 'miscellaneous') return 'miscellaneous';
  if (value === 'health' || value === 'medical') return 'health';
  return 'other';
}

function matchesCompany(row: ReportRow, companyId: string) {
  if (!companyId) return true;
  const company = companies.find((item) => item.id === companyId);
  return company ? company.match.test(row.insuranceCompany || '') : false;
}

function matchesBranch(row: ReportRow, companyId: string, branch: string) {
  if (companyId !== 'ceylinco' || !branch) return true;
  return (row.branch || '').toUpperCase() === branch;
}

function companyBuckets(rows: ReportRow[]) {
  const buckets = new Map<string, { label: string; rows: ReportRow[] }>();
  for (const row of rows) {
    const known = companies.find((company) => company.match.test(row.insuranceCompany || ''));
    const key = known?.id || (row.insuranceCompany || '').trim().toLowerCase() || 'other';
    const label = known?.label || (row.insuranceCompany || '').trim() || 'Other';
    const bucket = buckets.get(key) || { label, rows: [] };
    bucket.rows.push(row);
    buckets.set(key, bucket);
  }
  return [...buckets.values()].sort((left, right) => companyRank(left.rows[0]?.insuranceCompany) - companyRank(right.rows[0]?.insuranceCompany) || left.label.localeCompare(right.label));
}

function totalValues(reportColumns: Column[], reportRows: ReportRow[], label: string) {
  return reportColumns.map((column, index) => {
    if (!column.money) return index === 0 ? label : '';
    const total = reportRows.reduce((sum, row) => sum + (column.amount(row) || 0), 0);
    return moneyText(total);
  });
}

function quarterlySheet(reportColumns: Column[], reportRows: ReportRow[]) {
  const buckets = companyBuckets(reportRows);
  const lines: string[][] = [];
  for (const bucket of buckets) {
    lines.push(reportColumns.map((_, index) => (index === 0 ? bucket.label : '')));
    for (const row of bucket.rows) lines.push(reportColumns.map((column) => column.value(row)));
    lines.push(totalValues(reportColumns, bucket.rows, `${bucket.label} total`));
  }
  if (buckets.length > 1) lines.push(totalValues(reportColumns, reportRows, 'Total'));
  return lines;
}

function compareRows(left: ReportRow, right: ReportRow, companyId: string) {
  const company = companyRank(left.insuranceCompany) - companyRank(right.insuranceCompany);
  if (!companyId && company) return company;
  if ((companyId === 'ceylinco' || !companyId) && companyRank(left.insuranceCompany) === companies.findIndex((item) => item.id === 'ceylinco')) {
    const branch = branchRank(left.branch) - branchRank(right.branch);
    if (branch) return branch;
  }
  const date = new Date(left.entryDate || 0).getTime() - new Date(right.entryDate || 0).getTime();
  if (date) return date;
  return (left.policyNumber || '').localeCompare(right.policyNumber || '');
}

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function monthBounds(year: number, month: number) {
  const endDay = new Date(year, month, 0).getDate();
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    from: `${year}-${pad(month)}-01`,
    to: `${year}-${pad(month)}-${pad(endDay)}`,
  };
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function downloadLines(name: string, lines: string[]) {
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(name: string, groups: { title: string; columns: Column[]; rows: ReportRow[] }[]) {
  const lines: string[] = [];
  for (const group of groups) {
    if (groups.length > 1) lines.push(csvCell(group.title));
    lines.push(group.columns.map((column) => csvCell(column.label)).join(','));
    for (const row of group.rows) lines.push(group.columns.map((column) => csvCell(column.value(row))).join(','));
    lines.push('');
  }
  downloadLines(name, lines);
}

export function PolicyReportsSection() {
  const { admin } = useAuth();
  const incentiveAccess = canManageIncentives(admin?.email);
  const today = new Date();
  const [report, setReport] = useState<ReportId>('motor');
  const [companyId, setCompanyId] = useState('');
  const [branch, setBranch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [productType, setProductType] = useState<SectionId | ''>('');
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [savingPdf, setSavingPdf] = useState(false);

  const range = report === 'quarterly' ? monthBounds(year, month) : { from, to };

  useEffect(() => {
    if (report === 'incentive') return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      api.get('/policy-registers/report', { params: { from: range.from, to: range.to } })
        .then((response) => {
          setRows(response.data.data);
          setError('');
        })
        .catch(() => setError('The report could not be loaded.'))
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [range.from, range.to, report]);

  const filtered = useMemo(() => rows.filter((row) => matchesCompany(row, companyId) && matchesBranch(row, companyId, branch)).sort((left, right) => compareRows(left, right, companyId)), [rows, companyId, branch]);

  const groups = useMemo(() => {
    if (report === 'quarterly') {
      const chosen = productType ? sections.filter((section) => section.id === productType) : sections;
      return chosen.map((section) => ({
        title: section.label,
        columns: columnsFor('quarterly', section.id),
        rows: filtered.filter((row) => productSection(row.product) === section.id),
      }));
    }
    const book = report === 'motor' || report === 'ircsl-motor' ? 'motor' : 'non-motor';
    return [{
      title: reports.find((item) => item.id === report)?.label || 'Report',
      columns: columnsFor(report),
      rows: filtered.filter((row) => (book === 'motor' ? productSection(row.product) === 'motor' : productSection(row.product) !== 'motor')),
    }];
  }, [filtered, report, productType]);

  function exportCsv() {
    const company = companies.find((item) => item.id === companyId)?.label || 'all-companies';
    const period = range.from || range.to ? `${range.from || 'start'}-to-${range.to || 'end'}` : 'all-dates';
    const name = `policy-report-${report}-${company}${branch ? `-${branch}` : ''}-${period}.csv`;
    if (report === 'quarterly' && !companyId) {
      const lines: string[] = [];
      for (const group of groups) {
        lines.push(csvCell(group.title));
        lines.push(group.columns.map((column) => csvCell(column.label)).join(','));
        for (const line of quarterlySheet(group.columns, group.rows)) lines.push(line.map((cell) => csvCell(cell)).join(','));
        lines.push('');
      }
      downloadLines(name, lines);
      return;
    }
    downloadCsv(name, groups);
  }

  async function downloadPdf() {
    setPdfError('');
    setSavingPdf(true);
    const product = sections.find((item) => item.id === productType)?.label || 'All types';
    const topic = report === 'quarterly'
      ? `Quarterly returns ${monthNames[month - 1]} ${year}`
      : reports.find((item) => item.id === report)?.label || 'Policy report';
    const company = companies.find((item) => item.id === companyId)?.label || 'All companies';
    const period = range.from || range.to ? `${range.from || 'Start'} to ${range.to || 'end'}` : 'All debit dates';
    const subtitle = [company, branch ? `Branch ${branch}` : '', report === 'quarterly' ? product : '', period].filter(Boolean).join('   ·   ');
    try {
      const response = await api.post('/policy-registers/report/pdf', {
        topic,
        subtitle,
        groups: groups.map((group) => ({
          title: report === 'quarterly' ? `${group.title} · ${monthNames[month - 1]} ${year}` : group.title,
          columns: group.columns.map((column) => column.label),
          rows: report === 'quarterly' && !companyId
            ? quarterlySheet(group.columns, group.rows)
            : group.rows.length === 0 ? [] : [
              ...group.rows.map((row) => group.columns.map((column) => column.value(row))),
              totalValues(group.columns, group.rows, 'Total'),
            ],
        })),
      }, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setPdfError('The PDF could not be downloaded.');
    } finally {
      setSavingPdf(false);
    }
  }

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-2xl font-bold">Reports</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Rows follow the company order, then debit date. Motor is the Motor product code. Every other product code is non-motor. Ceylinco can also be limited to one branch, shown by its short code.</p>
        </div>
        {report === 'incentive' ? null : (
          <div className="flex gap-2">
            <button type="button" className="rounded-full border px-4 py-2 text-sm font-semibold" onClick={exportCsv}>Download CSV</button>
            <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-navy-950 disabled:opacity-60" disabled={savingPdf} onClick={() => void downloadPdf()}>{savingPdf ? 'Preparing PDF…' : 'Download PDF'}</button>
          </div>
        )}
      </div>
      <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
        <label className="text-sm font-medium text-navy-900">Report
          <select className="field mt-1.5" value={report} onChange={(event) => setReport(event.target.value as ReportId)}>
            {reports.filter((item) => item.id !== 'incentive' || incentiveAccess).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {report === 'incentive' ? null : <label className="text-sm font-medium text-navy-900">Insurance company
          <select className="field mt-1.5" value={companyId} onChange={(event) => { setCompanyId(event.target.value); if (event.target.value !== 'ceylinco') setBranch(''); }}>
            <option value="">All companies</option>
            {companies.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>}
        {report !== 'incentive' && companyId === 'ceylinco' ? (
          <label className="text-sm font-medium text-navy-900">Ceylinco branch
            <select className="field mt-1.5" value={branch} onChange={(event) => setBranch(event.target.value)}>
              <option value="">All branches</option>
              {branches.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
        ) : null}
        {report === 'incentive' ? null : report === 'quarterly' ? (
          <>
            <label className="text-sm font-medium text-navy-900">Year
              <input className="field mt-1.5" type="number" min={2000} max={2100} value={year} onChange={(event) => setYear(Number(event.target.value) || today.getFullYear())} />
            </label>
            <label className="text-sm font-medium text-navy-900">Month
              <select className="field mt-1.5" value={month} onChange={(event) => setMonth(Number(event.target.value))} aria-label="Filter quarterly returns by month">
                {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-navy-900">Product code
              <select className="field mt-1.5" value={productType} onChange={(event) => setProductType(event.target.value as SectionId | '')}>
                <option value="">All types</option>
                {sections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="text-sm font-medium text-navy-900">Debit date from
              <input className="field mt-1.5" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="text-sm font-medium text-navy-900">Debit date to
              <input className="field mt-1.5" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
          </>
        )}
      </div>
      {report === 'incentive' && incentiveAccess ? <UnSalesIncentiveReport /> : null}
      {report === 'incentive' ? null : error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
      {report === 'incentive' ? null : pdfError ? <p role="alert" className="mt-4 text-sm text-red-700">{pdfError}</p> : null}
      {report === 'incentive' ? null : loading ? <p className="mt-4 text-sm text-slate-600">Loading report…</p> : null}
      {report === 'incentive' ? null : groups.map((group) => (
        <div key={group.title} className="mt-6">
          <h3 className="text-lg font-bold">{group.title}{report === 'quarterly' ? ` · ${monthNames[month - 1]} ${year}` : ''}</h3>
          <p className="mt-1 text-sm text-slate-600">{group.rows.length} {group.rows.length === 1 ? 'policy' : 'policies'}</p>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-navy-900 text-white">
                <tr>
                  {group.columns.map((column) => <th key={column.key} title={column.full} className={`whitespace-nowrap px-3 py-2 font-semibold${column.full ? ' cursor-help' : ''}`}>{column.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {group.rows.length === 0 ? (
                  <tr><td className="px-3 py-4 text-slate-600" colSpan={group.columns.length}>No policies match these filters.</td></tr>
                ) : report === 'quarterly' && !companyId ? companyBuckets(group.rows).map((bucket, bucketIndex, buckets) => (
                  <Fragment key={bucket.label}>
                    <tr className="border-t border-slate-200 bg-navy-950 text-white">
                      <td className="px-3 py-2 font-semibold" colSpan={group.columns.length}>{bucket.label}</td>
                    </tr>
                    {bucket.rows.map((row) => (
                      <tr key={`${row.source || 'register'}-${row._id}`} className="border-t border-slate-200 align-top">
                        {group.columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{column.value(row)}</td>)}
                      </tr>
                    ))}
                    <tr className="border-t border-gold bg-amber-50 font-semibold">
                      {totalValues(group.columns, bucket.rows, `${bucket.label} total`).map((cell, index) => (
                        <td key={group.columns[index].key} className="whitespace-nowrap px-3 py-2">{cell}</td>
                      ))}
                    </tr>
                    {bucketIndex === buckets.length - 1 && buckets.length > 1 ? (
                      <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
                        {totalValues(group.columns, group.rows, 'Total').map((cell, index) => (
                          <td key={group.columns[index].key} className="whitespace-nowrap px-3 py-2">{cell}</td>
                        ))}
                      </tr>
                    ) : null}
                  </Fragment>
                )) : (
                  <>
                    {group.rows.map((row) => (
                      <tr key={`${row.source || 'register'}-${row._id}`} className="border-t border-slate-200 align-top">
                        {group.columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{column.value(row)}</td>)}
                      </tr>
                    ))}
                    <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
                      {totalValues(group.columns, group.rows, 'Total').map((cell, index) => (
                        <td key={group.columns[index].key} className="whitespace-nowrap px-3 py-2">{cell}</td>
                      ))}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}
