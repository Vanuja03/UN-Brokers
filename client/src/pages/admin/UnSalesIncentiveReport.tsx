import { useEffect, useState } from 'react';
import { fetchUnSalesCodes } from '../../content/unSalesCodes';
import { api } from '../../services/api';

type Money = { ex: number; rcc: number; tc: number; total: number };
type MonthRow = Money & { month: number; label: string };
type Person = { salesCode: string; months: MonthRow[]; total: Money };
type Report = { year: number; people: Person[]; total: { months: MonthRow[] } & Money };
type IncentivePolicy = {
  _id: string;
  entryDate: string;
  debitNoteNo: string;
  policyNumber: string;
  product: string;
  customerName: string;
  vehicleNumber: string;
  sumInsured: number;
  premiumNet: number;
  premiumRcc: number;
  premiumTc: number;
  insuranceCompany: string;
  branch: string;
  unSalesPerson: string;
  incentiveEx: number;
  incentiveRcc: number;
  incentiveTc: number;
  incentiveTotal: number;
};
type OpenMonth = { salesCode: string; month: number };

const policyColumns: { label: string; value: (row: IncentivePolicy) => string }[] = [
  { label: 'Debit date', value: (row) => policyDay(row.entryDate) },
  { label: 'Debit note no', value: (row) => row.debitNoteNo },
  { label: 'Policy no', value: (row) => row.policyNumber },
  { label: 'Product', value: (row) => row.product },
  { label: 'Insured', value: (row) => row.customerName },
  { label: 'Vehicle no', value: (row) => row.vehicleNumber },
  { label: 'Sum insured', value: (row) => moneyText(row.sumInsured) },
  { label: 'Prem. EX RCC/TC', value: (row) => moneyText(row.premiumNet) },
  { label: 'Prem. RCC', value: (row) => moneyText(row.premiumRcc) },
  { label: 'Prem. TC', value: (row) => moneyText(row.premiumTc) },
  { label: 'Inc. EX RCC/TC', value: (row) => moneyText(row.incentiveEx) },
  { label: 'Inc. RCC', value: (row) => moneyText(row.incentiveRcc) },
  { label: 'Inc. TC', value: (row) => moneyText(row.incentiveTc) },
  { label: 'Total', value: (row) => moneyText(row.incentiveTotal) },
  { label: 'Insurer', value: (row) => row.insuranceCompany },
  { label: 'Branch', value: (row) => row.branch },
];

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const columns: { key: keyof Money; label: string; full: string }[] = [
  { key: 'ex', label: 'Inc. EX RCC/TC', full: 'Incentive EX RCC/TC' },
  { key: 'rcc', label: 'Inc. RCC', full: 'Incentive RCC' },
  { key: 'tc', label: 'Inc. TC', full: 'Incentive TC' },
  { key: 'total', label: 'Total', full: 'Total incentive' },
];

function moneyText(value: number) {
  return new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);
}

function policyDay(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getUTCFullYear()}`;
}

function cells(row: Money) {
  return columns.map((column) => moneyText(row[column.key]));
}

function sumMoney(rows: Money[]): Money {
  const summed = rows.reduce((sum, row) => ({
    ex: Math.round((sum.ex + row.ex) * 100) / 100,
    rcc: Math.round((sum.rcc + row.rcc) * 100) / 100,
    tc: Math.round((sum.tc + row.tc) * 100) / 100,
    total: 0,
  }), { ex: 0, rcc: 0, tc: 0, total: 0 });
  summed.total = Math.round((summed.ex + summed.rcc + summed.tc) * 100) / 100;
  return summed;
}

export function UnSalesIncentiveReport() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [salesCodes, setSalesCodes] = useState<string[]>([]);
  const [salesCode, setSalesCode] = useState('');
  const [month, setMonth] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [savingPdf, setSavingPdf] = useState(false);
  const [open, setOpen] = useState<OpenMonth | null>(null);
  const [policies, setPolicies] = useState<IncentivePolicy[]>([]);
  const [policiesError, setPoliciesError] = useState('');
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policiesPdf, setPoliciesPdf] = useState(false);

  useEffect(() => {
    let active = true;
    const load = (background: boolean) => {
      if (!background) setLoading(true);
      api.get('/policy-registers/incentive-report', { params: { year } })
        .then((response) => {
          if (!active) return;
          setReport(response.data.data);
          setError('');
        })
        .catch(() => {
          if (active && !background) setError('The incentive report could not be loaded.');
        })
        .finally(() => {
          if (active && !background) setLoading(false);
        });
      fetchUnSalesCodes()
        .then((names) => {
          if (active && names.length > 0) setSalesCodes(names);
        })
        .catch(() => undefined);
    };
    const timer = window.setTimeout(() => load(false), 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [year]);

  useEffect(() => {
    setOpen(null);
  }, [year, salesCode, month]);

  useEffect(() => {
    if (!open) {
      setPolicies([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setPoliciesLoading(true);
      api.get('/policy-registers/incentive-policies', { params: { year, month: open.month, sales: open.salesCode } })
        .then((response) => {
          setPolicies(response.data.data.policies);
          setPoliciesError('');
        })
        .catch(() => setPoliciesError('The policies for this month could not be loaded.'))
        .finally(() => setPoliciesLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, year]);

  const filterNames = report ? report.people.map((person) => person.salesCode) : salesCodes;
  const sections = report ? report.people.filter((person) => !salesCode || person.salesCode === salesCode).map((person) => {
    const rows = person.months.filter((row) => !month || row.month === Number(month));
    return { title: person.salesCode, rows, total: sumMoney(rows) };
  }) : [];
  const overall = sumMoney(sections.map((section) => section.total));
  const showOverall = sections.length > 1;
  const overallRows: MonthRow[] = showOverall
    ? (month ? [Number(month)] : monthNames.map((_, index) => index + 1)).map((monthNumber) => ({
      month: monthNumber,
      label: monthNames[monthNumber - 1],
      ...sumMoney(sections.flatMap((section) => section.rows.filter((row) => row.month === monthNumber))),
    }))
    : [];

  function exportCsv() {
    if (!report) return;
    const lines = ['"UN sales code","Month","Incentive EX RCC/TC","Incentive RCC","Incentive TC","Total incentive"'];
    const push = (name: string, rows: MonthRow[], total: Money) => {
      for (const row of rows) lines.push([name, row.label, ...cells(row)].map((cell) => `"${cell}"`).join(','));
      lines.push([name, 'Total', ...cells(total)].map((cell) => `"${cell}"`).join(','));
    };
    for (const section of sections) push(section.title, section.rows, section.total);
    if (showOverall) push('Total', overallRows, overall);
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `un-sales-incentive-${report.year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadPdf() {
    if (!report) return;
    setPdfError('');
    setSavingPdf(true);
    const groups = [
      ...sections.map((section) => ({
        title: section.title,
        columns: ['Month', ...columns.map((column) => column.label)],
        rows: [...section.rows.map((row) => [row.label, ...cells(row)]), ['Total', ...cells(section.total)]],
      })),
      ...(showOverall ? [{
        title: 'Total',
        columns: ['Month', ...columns.map((column) => column.label)],
        rows: [...overallRows.map((row) => [row.label, ...cells(row)]), ['Total', ...cells(overall)]],
      }] : []),
    ];
    try {
      const response = await api.post('/policy-registers/report/pdf', {
        topic: `UN sales incentive ${report.year}`,
        subtitle: [salesCode || 'All UN sales codes', month ? monthNames[Number(month) - 1] : 'All months', String(report.year)].join('   ·   '),
        groups,
      }, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `un-sales-incentive-${report.year}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setPdfError('The PDF could not be downloaded.');
    } finally {
      setSavingPdf(false);
    }
  }

  async function downloadPolicies() {
    if (!open || !report) return;
    setPoliciesError('');
    setPoliciesPdf(true);
    const who = open.salesCode || 'All UN sales codes';
    const when = `${monthNames[open.month - 1]} ${report.year}`;
    try {
      const response = await api.post('/policy-registers/report/pdf', {
        topic: `${who} policies ${when}`,
        subtitle: 'Policy registers for this UN sales code and debit month',
        groups: [{
          title: `${who} · ${when}`,
          columns: policyColumns.map((column) => column.label),
          rows: policies.map((row) => policyColumns.map((column) => column.value(row))),
        }],
      }, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${who}-${when}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.pdf';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setPoliciesError('The PDF could not be downloaded.');
    } finally {
      setPoliciesPdf(false);
    }
  }

  function toggleMonth(sales: string, monthNumber: number) {
    setOpen((current) => (current?.salesCode === sales && current.month === monthNumber ? null : { salesCode: sales, month: monthNumber }));
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-medium text-navy-900">Year
            <input className="field mt-1.5 w-32" type="number" min={2000} max={2100} value={year} onChange={(event) => setYear(Number(event.target.value) || new Date().getFullYear())} />
          </label>
          <label className="text-sm font-medium text-navy-900">UN sales code
            <select className="field mt-1.5" value={salesCode} onChange={(event) => setSalesCode(event.target.value)} aria-label="Filter by UN sales code">
              <option value="">All sales persons</option>
              {filterNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-navy-900">Month
            <select className="field mt-1.5" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Filter by month">
              <option value="">All months</option>
              {monthNames.map((name, index) => <option key={name} value={String(index + 1)}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <button type="button" className="rounded-full border px-4 py-2 text-sm font-semibold" onClick={exportCsv} disabled={!report}>Download CSV</button>
          <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-navy-950 disabled:opacity-60" disabled={!report || savingPdf} onClick={() => void downloadPdf()}>{savingPdf ? 'Preparing PDF…' : 'Download PDF'}</button>
        </div>
      </div>
      <p className="mt-3 max-w-3xl text-sm text-slate-600">Each month uses the debit date. Select a month to see that UN sales person’s policy registers, and download them as a PDF. The incentive is the premium EX RCC/TC, RCC, and TC multiplied by that person’s percentage for the product code.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
      {pdfError ? <p role="alert" className="mt-4 text-sm text-red-700">{pdfError}</p> : null}
      {loading ? <p className="mt-4 text-sm text-slate-600">Loading report…</p> : null}
      {[...sections, ...(showOverall ? [{ title: 'Total', rows: overallRows, total: overall }] : [])].map((section) => (
        <div key={section.title} className="mt-6">
          <h3 className="text-lg font-bold">{section.title}</h3>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-navy-900 text-white">
                <tr>
                  <th className="px-3 py-2 font-semibold">Month</th>
                  {columns.map((column) => <th key={column.key} title={column.full} className="cursor-help whitespace-nowrap px-3 py-2 font-semibold">{column.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {section.rows.map((row) => {
                  const personCode = section.title === 'Total' ? '' : section.title;
                  const selected = open?.salesCode === personCode && open.month === row.month;
                  return (
                    <tr key={row.month} className={`border-t border-slate-200 ${selected ? 'bg-amber-50' : ''}`}>
                      <td className="px-3 py-2">
                        <button type="button" className="font-semibold text-navy-900 underline" aria-expanded={selected} onClick={() => toggleMonth(personCode, row.month)}>{row.label}</button>
                      </td>
                      {columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{moneyText(row[column.key])}</td>)}
                    </tr>
                  );
                })}
                <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
                  <td className="px-3 py-2">Total</td>
                  {columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{moneyText(section.total[column.key])}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          {open && (section.title === 'Total' ? open.salesCode === '' : open.salesCode === section.title) ? (
            <div className="mt-4 rounded-2xl border-2 border-gold bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="text-base font-bold">{open.salesCode || 'All UN sales codes'} · {monthNames[open.month - 1]} {report?.year}</h4>
                <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-navy-950 disabled:opacity-60" disabled={policiesPdf || policies.length === 0} onClick={() => void downloadPolicies()}>{policiesPdf ? 'Preparing PDF…' : 'Download PDF'}</button>
              </div>
              {policiesError ? <p role="alert" className="mt-3 text-sm text-red-700">{policiesError}</p> : null}
              {policiesLoading ? <p className="mt-3 text-sm text-slate-600">Loading policies…</p> : null}
              {!policiesLoading && policies.length === 0 ? <p className="mt-3 text-sm text-slate-600">No policies for this sales person in this month.</p> : null}
              {policies.length > 0 ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-[72rem] w-full text-left text-sm">
                    <thead className="bg-navy-900 text-white">
                      <tr>{policyColumns.map((column) => <th key={column.label} className="whitespace-nowrap px-3 py-2 font-semibold">{column.label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {policies.map((row) => (
                        <tr key={row._id} className="border-t border-slate-200 align-top">
                          {policyColumns.map((column) => <td key={column.label} className="whitespace-nowrap px-3 py-2">{column.value(row)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
