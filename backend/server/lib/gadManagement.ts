import { z } from 'zod';
import { parseBarangaySelection } from './gadBarangaySelection';
import { ValidationError } from './errors';

const pageNumber = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(100000));
const filters = z.object({
  seriesId: z.string().uuid(),
  period: z.string().regex(/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/).optional(),
  barangayId: z.string().uuid().optional(),
  barangayIds: z.string().optional(),
  search: z.string().trim().min(1).max(200).optional(),
  origin: z.enum(['manual', 'csv', 'xlsx', 'other']).optional(),
  batchId: z.string().uuid().optional(),
  page: pageNumber.default(1),
  limit: pageNumber.pipe(z.number().max(100)).default(20),
}).strict();

export function managementFilters(input: unknown) {
  const parsed = filters.safeParse(input);
  if (!parsed.success) throw new ValidationError('Use one source series, an exact period (YYYY, YYYY-Q1–Q4 or YYYY-MM), valid identifiers and origin, and positive page/limit values (limit at most 100).');
  const { barangayIds, ...rest } = parsed.data;
  return { ...rest, ...(barangayIds === undefined ? {} : { barangayIds: parseBarangaySelection(barangayIds) }) };
}

export function entryOrigin(filename: string | null) {
  if (filename === null) return 'manual' as const;
  if (/\.csv$/i.test(filename)) return 'csv' as const;
  if (/\.xlsx$/i.test(filename)) return 'xlsx' as const;
  return 'other' as const;
}
