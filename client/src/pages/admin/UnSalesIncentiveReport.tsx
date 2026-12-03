import { useEffect, useState } from 'react';
import { api } from '../../services/api';

type Money = { ex: number; rcc: number; tc: number; total: number };
type MonthRow = Money & { month: number; label: string };
type Person = { salesCode: string; months: MonthRow[]; total: Money };
type Report = { year: number; people: Person[]; total: { months: MonthRow[] } & Money };

const salesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'];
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
  const [salesCode, setSalesCode] = useState('');
  const [month, setMonth] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [savingPdf, setSavingPdf] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      api.get('/policy-registers/incentive-report', { params: { year } })
        .then((response) => {
          setReport(response.data.data);
          setError('');
        })
        .catch(() => setError('The incentive report could not be loaded.'))
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [year]);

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
              {salesCodes.map((name) => <option key={name} value={name}>{name}</option>)}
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
      <p className="mt-3 max-w-3xl text-sm text-slate-600">Each month uses the debit date. The incentive is the policy premium EX RCC/TC, RCC, and TC multiplied by that UN sales code’s percentage for the product code.</p>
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
                {section.rows.map((row) => (
                  <tr key={row.month} className="border-t border-slate-200">
                    <td className="px-3 py-2">{row.label}</td>
                    {columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{moneyText(row[column.key])}</td>)}
                  </tr>
                ))}
                <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
                  <td className="px-3 py-2">Total</td>
                  {columns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-2">{moneyText(section.total[column.key])}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
