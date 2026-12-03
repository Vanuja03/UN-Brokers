import { FormEvent, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../../services/api';
import { canManageIncentives } from '../../content/incentiveAccess';
import { useAuth } from '../../context/AuthContext';

const salesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'] as const;
const products = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'] as const;
const rateKeys = ['exRcc', 'rcc', 'tc'] as const;

type RateKey = (typeof rateKeys)[number];
type RateRow = { salesCode: string; product: string; exRcc: string; rcc: string; tc: string };
type SavedRate = { salesCode: string; product: string; exRcc?: number; rcc?: number; tc?: number };

const rateTitles: Record<RateKey, string> = {
  exRcc: 'Incentive EX RCC/TC rate',
  rcc: 'Incentive RCC rate',
  tc: 'Incentive TC rate',
};

function blankRates(): RateRow[] {
  return salesCodes.flatMap((salesCode) => products.map((product) => ({ salesCode, product, exRcc: '0', rcc: '0', tc: '0' })));
}

function applySaved(saved?: SavedRate[]) {
  return blankRates().map((row) => {
    const found = saved?.find((item) => item.salesCode === row.salesCode && item.product === row.product);
    if (!found) return row;
    return {
      ...row,
      exRcc: String(found.exRcc ?? 0),
      rcc: String(found.rcc ?? 0),
      tc: String(found.tc ?? 0),
    };
  });
}

function parseRate(value: string) {
  const cleaned = value.trim();
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned) || Number(cleaned) > 100) return null;
  return Number(cleaned);
}

export function SettingsPage() {
  const { admin } = useAuth();
  const allowed = canManageIncentives(admin?.email);
  const [rates, setRates] = useState<RateRow[]>(blankRates);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [logs, setLogs] = useState<{ _id: string; action: string; createdAt: string }[]>([]);

  useEffect(() => {
    if (admin?.role !== 'admin') return;
    api.get('/settings').then((response) => {
      if (allowed) setRates(applySaved(response.data.data?.unSalesIncentiveRates));
      setReady(true);
    }).catch(() => {
      setMessage('Settings could not be loaded.');
      setReady(true);
    });
    api.get('/admin/audit').then((response) => setLogs(response.data.data)).catch(() => undefined);
  }, [admin?.role, allowed]);

  if (admin?.role !== 'admin') return <p>Only an administrator can change settings.</p>;
  if (!ready) return <p>Loading settings…</p>;

  function updateRate(salesCode: string, product: string, key: RateKey, value: string) {
    setRates((current) => current.map((row) => (row.salesCode === salesCode && row.product === product ? { ...row, [key]: value } : row)));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const payload = rates.map((row) => {
      const exRcc = parseRate(row.exRcc);
      const rcc = parseRate(row.rcc);
      const tc = parseRate(row.tc);
      return exRcc == null || rcc == null || tc == null ? null : { salesCode: row.salesCode, product: row.product, exRcc, rcc, tc };
    });
    if (payload.some((row) => row == null)) {
      setMessage('Enter each rate as a percentage from 0 to 100, with up to two decimal places.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await api.put('/settings/policy-register', { rates: payload });
      setMessage('Policy register settings saved.');
    } catch (error) {
      setMessage(getErrorMessage(error, 'Could not save settings.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>
      {message ? <p className="text-sm text-navy-900">{message}</p> : null}
      {allowed ? (
        <form onSubmit={(event) => void save(event)} className="rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Policy register settings</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Set the incentive percentage for each UN sales code and product code. A policy incentive is its premium EX RCC/TC, RCC, and TC multiplied by the matching percentages.</p>
          <div className="mt-4 grid gap-4">
            {salesCodes.map((salesCode) => (
              <section key={salesCode} className="rounded-2xl border-2 border-gold bg-amber-50/40 p-4">
                <h3 className="text-lg font-bold text-navy-900">{salesCode}</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-[32rem] w-full text-left text-sm">
                    <thead className="bg-navy-900 text-white">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Product code</th>
                        <th title={rateTitles.exRcc} className="cursor-help px-3 py-2 font-semibold">EX RCC %</th>
                        <th title={rateTitles.rcc} className="cursor-help px-3 py-2 font-semibold">RCC %</th>
                        <th title={rateTitles.tc} className="cursor-help px-3 py-2 font-semibold">TC %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rates.filter((row) => row.salesCode === salesCode).map((row) => (
                        <tr key={row.product} className="border-t border-slate-200">
                          <td className="px-3 py-2 font-semibold">{row.product}</td>
                          {rateKeys.map((key) => (
                            <td key={key} className="px-3 py-2">
                              <input className="field w-24" inputMode="decimal" aria-label={`${row.salesCode} ${row.product} ${rateTitles[key]}`} value={row[key]} onChange={(event) => updateRate(row.salesCode, row.product, key, event.target.value)} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
          <button className="mt-4 w-fit rounded-full bg-navy-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
        </form>
      ) : (
        <section className="rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Policy register settings</h2>
          <p className="mt-1 text-sm text-slate-600">You do not have access to view or change these incentive rates.</p>
        </section>
      )}
      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-xl font-bold">Recent staff activity</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          {logs.slice(0, 12).map((log) => <li key={log._id}>{new Date(log.createdAt).toLocaleString()} · {log.action}</li>)}
        </ul>
      </section>
    </div>
  );
}
