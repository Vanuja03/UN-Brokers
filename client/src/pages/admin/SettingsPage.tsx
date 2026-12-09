import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, getErrorMessage } from '../../services/api';
import { canManageIncentives } from '../../content/incentiveAccess';
import { useAuth } from '../../context/AuthContext';

const defaultSalesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'];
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

function rowsFor(people: string[], saved?: SavedRate[]) {
  return people.flatMap((salesCode) => products.map((product) => {
    const found = saved?.find((item) => item.salesCode === salesCode && item.product === product);
    return {
      salesCode,
      product,
      exRcc: String(found?.exRcc ?? 0),
      rcc: String(found?.rcc ?? 0),
      tc: String(found?.tc ?? 0),
    };
  }));
}

function peopleFrom(savedPeople?: string[], saved?: SavedRate[]) {
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (value?: string) => {
    const name = (value || '').trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    names.push(name);
  };
  const stored = (savedPeople || []).map((name) => name.trim()).filter(Boolean);
  for (const name of stored.length > 0 ? stored : defaultSalesCodes) add(name);
  if (stored.length === 0) {
    for (const rate of saved || []) add(rate.salesCode);
  }
  return names;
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
  const [people, setPeople] = useState<string[]>(defaultSalesCodes);
  const [newName, setNewName] = useState('');
  const [rates, setRates] = useState<RateRow[]>(() => rowsFor(defaultSalesCodes));
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [logs, setLogs] = useState<{ _id: string; action: string; createdAt: string }[]>([]);
  const saveRequest = useRef(0);

  useEffect(() => {
    if (admin?.role !== 'admin') return;
    api.get('/settings').then((response) => {
      if (allowed) {
        const nextPeople = peopleFrom(response.data.data?.unSalesPersons, response.data.data?.unSalesIncentiveRates);
        setPeople(nextPeople);
        setRates(rowsFor(nextPeople, response.data.data?.unSalesIncentiveRates));
      }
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

  async function persist(nextPeople: string[], nextRates: RateRow[], notice: string) {
    const payload = nextRates.map((row) => {
      const exRcc = parseRate(row.exRcc);
      const rcc = parseRate(row.rcc);
      const tc = parseRate(row.tc);
      return exRcc == null || rcc == null || tc == null ? null : { salesCode: row.salesCode, product: row.product, exRcc, rcc, tc };
    });
    if (payload.some((row) => row == null)) {
      setMessage('Enter each rate as a percentage from 0 to 100, with up to two decimal places.');
      return;
    }
    const requestId = ++saveRequest.current;
    setSaving(true);
    setMessage('');
    try {
      const response = await api.put('/settings/policy-register', { salesPersons: nextPeople, rates: payload });
      if (requestId !== saveRequest.current) return;
      const savedPeople = response.data.data?.salesPersons;
      if (Array.isArray(savedPeople) && savedPeople.length > 0) setPeople(savedPeople.filter((name: unknown): name is string => typeof name === 'string'));
      setMessage(notice);
    } catch (error) {
      if (requestId !== saveRequest.current) return;
      setMessage(getErrorMessage(error, 'Could not save settings.'));
    } finally {
      if (requestId === saveRequest.current) setSaving(false);
    }
  }

  function addPerson() {
    const name = newName.trim();
    if (!name) {
      setMessage('Enter a UN sales code.');
      return;
    }
    if (people.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setMessage('That UN sales code is already listed.');
      return;
    }
    const nextPeople = [...people, name];
    const nextRates = [...rates, ...products.map((product) => ({ salesCode: name, product, exRcc: '0', rcc: '0', tc: '0' }))];
    setPeople(nextPeople);
    setRates(nextRates);
    setNewName('');
    void persist(nextPeople, nextRates, `${name} is saved and now appears in the policy register and incentive report.`);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    void persist(people, rates, 'Policy register settings saved.');
  }

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>
      {message ? <p className="text-sm text-navy-900">{message}</p> : null}
      {allowed ? (
        <form onSubmit={(event) => void save(event)} className="rounded-2xl bg-white p-5">
          <h2 className="text-xl font-bold">Policy register settings</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Set the incentive percentage for each UN sales code and product code. Adding a sales person saves that name into the policy register and incentive report dropdowns. A policy incentive is its premium EX RCC/TC, RCC, and TC multiplied by the matching percentages.</p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-navy-900">New UN sales code
              <input className="field mt-1.5" value={newName} aria-label="New UN sales code" onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addPerson(); } }} />
            </label>
            <button type="button" className="rounded-full border border-navy-900 px-4 py-2 text-sm font-semibold text-navy-900 disabled:opacity-60" disabled={saving} onClick={addPerson}>Add sales person</button>
          </div>
          <div className="mt-4 grid gap-4">
            {people.map((salesCode) => (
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
