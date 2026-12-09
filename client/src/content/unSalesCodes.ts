import { api } from '../services/api';

export const defaultUnSalesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'];

export async function fetchUnSalesCodes() {
  const response = await api.get('/policy-registers/un-sales-codes');
  const names = response.data?.data;
  if (!Array.isArray(names)) return [];
  return names.filter((name): name is string => typeof name === 'string' && name.trim().length > 0);
}
