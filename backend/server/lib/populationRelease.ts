import { z } from 'zod';
import { TALIBON_ROSTER } from './talibonRoster';

const count = z.number().int().min(0).max(2147483647);
const rows = z.array(z.union([
  z.object({ code: z.string(), male: count, female: count }).strict(),
  z.object({ code: z.string(), male: z.null(), female: z.null() }).strict(),
]))
  .length(TALIBON_ROSTER.length)
  .refine(values => values.some(row => row.male !== null))
  .refine(values => TALIBON_ROSTER.every(place => values.some(row => row.code === place.code)));

export const reportKey = z.object({
  seriesId: z.string().uuid(),
  period: z.string().regex(/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/),
}).strict();

export const releaseAction = z.discriminatedUnion('action', [
  reportKey.extend({ action: z.literal('publish'), approved: z.literal(true), rows, replaceReleaseId: z.string().uuid().optional() }),
  reportKey.extend({ action: z.literal('withdraw'), releaseId: z.string().uuid(), confirmed: z.literal(true) }),
]);

export function publishedCount(snapshot: unknown) {
  return rows.parse(snapshot).filter(row => row.male !== null).length;
}

// Validate the entire stored snapshot on read, and use only official display names.
// No free text, private references or database barangay IDs cross this boundary.
export function publicPopulation(release: { id: string; period: string; publishedAt: Date; snapshot: unknown }) {
  const values = rows.parse(release.snapshot);
  return {
    releaseId: release.id, period: reportKey.shape.period.parse(release.period),
    publishedAt: release.publishedAt.toISOString(),
    rows: TALIBON_ROSTER.map(({ code, name }) => {
      const { male, female } = values.find(row => row.code === code)!;
      return { code, barangayName: name, male, female };
    }),
  };
}
