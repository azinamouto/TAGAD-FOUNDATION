import { z } from 'zod';
import { ValidationError } from './errors';

// Omitted means all authorized barangays; [] is an explicitly empty selection.
export function validateBarangayIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  const parsed = z.array(z.string().uuid()).max(1000).safeParse(value);
  if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) {
    throw new ValidationError('Select up to 1,000 unique barangay identifiers.');
  }
  return parsed.data;
}

export function parseBarangaySelection(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new ValidationError('Provide one JSON array of barangay identifiers.');
  let parsed: unknown;
  try { parsed = JSON.parse(value); }
  catch { throw new ValidationError('Provide one JSON array of barangay identifiers.'); }
  return validateBarangayIds(parsed);
}
