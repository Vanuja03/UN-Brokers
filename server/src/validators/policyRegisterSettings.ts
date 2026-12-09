import { z } from 'zod';

const products = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'] as const;

const percent = z.preprocess((value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return value.trim();
}, z.string().superRefine((value, ctx) => {
  if (!value) return;
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid percentage.' });
    return;
  }
  if (Number(value) > 100) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a percentage up to 100.' });
}).transform((value) => (value ? Number(value) : 0)));

const salesName = z.string().trim().min(1, 'Enter a UN sales code.').max(40);

export const policyRegisterSettingsSchema = z.object({
  salesPersons: z.array(salesName).min(1).max(40),
  rates: z.array(z.object({
    salesCode: salesName,
    product: z.enum(products),
    exRcc: percent,
    rcc: percent,
    tc: percent,
  })).max(200),
}).superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.salesPersons.forEach((name, index) => {
    const key = name.toLowerCase();
    if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'This UN sales code is already listed.', path: ['salesPersons', index] });
    seen.add(key);
  });
  value.rates.forEach((rate, index) => {
    if (!seen.has(rate.salesCode.toLowerCase())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Choose a listed UN sales code.', path: ['rates', index, 'salesCode'] });
    }
  });
}).transform((value) => {
  const canonical = new Map(value.salesPersons.map((name) => [name.toLowerCase(), name]));
  return {
    salesPersons: value.salesPersons,
    rates: value.rates.map((rate) => ({ ...rate, salesCode: canonical.get(rate.salesCode.toLowerCase()) || rate.salesCode })),
  };
});
