import { z } from 'zod';

const salesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'] as const;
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

export const policyRegisterSettingsSchema = z.object({
  rates: z.array(z.object({
    salesCode: z.enum(salesCodes),
    product: z.enum(products),
    exRcc: percent,
    rcc: percent,
    tc: percent,
  })).max(40),
});
