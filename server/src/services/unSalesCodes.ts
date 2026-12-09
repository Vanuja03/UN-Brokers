const defaultUnSalesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'];

export function resolveUnSalesCodes(stored?: string[] | null, rates?: { salesCode?: string }[] | null) {
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (value?: string) => {
    const name = (value || '').trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    names.push(name);
  };
  const saved = (stored || []).map((name) => name.trim()).filter(Boolean);
  for (const name of saved.length > 0 ? saved : defaultUnSalesCodes) add(name);
  if (saved.length === 0) {
    for (const rate of rates || []) add(rate.salesCode);
  }
  return names;
}
