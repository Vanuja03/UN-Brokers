import { z } from 'zod';

const cell = z.string().max(300);
const heading = z.string().trim().min(1).max(120);

export const policyReportPdfSchema = z.object({
  topic: heading,
  subtitle: z.string().trim().max(240).optional().default(''),
  groups: z.array(z.object({
    title: heading,
    columns: z.array(heading).min(1).max(40),
    rows: z.array(z.array(cell).max(40)).max(2000),
  })).min(1).max(40),
});

export type PolicyReportPdfBody = z.infer<typeof policyReportPdfSchema>;
