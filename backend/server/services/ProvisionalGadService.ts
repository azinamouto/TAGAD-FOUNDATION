import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { z } from 'zod';
import type { PrismaClient, Prisma } from '@prisma/client';
import type { Request } from 'express';
import prisma from '../lib/prisma';
import { AppError, ConflictError, ForbiddenError, ValidationError } from '../lib/errors';
import { parseCsv } from '../lib/csvParser';
import { AuditService } from './AuditService';
import { statisticsCsv } from '../lib/gadStatisticsCsv';
import { validateBarangayIds } from '../lib/gadBarangaySelection';
import { TALIBON_ROSTER, TALIBON_PSGC_SOURCE, rosterName, legacySeedPlace, currentDirectory } from '../lib/talibonRoster';
import { managementFilters, entryOrigin } from '../lib/gadManagement';
import { publishedCount, releaseAction, reportKey } from '../lib/populationRelease';

function shares(male: number, female: number) {
  const total = male + female;
  if (!total) return null;
  const maleBasisPoints = Math.round(male * 10000 / total);
  return { male: maleBasisPoints / 100, female: (10000 - maleBasisPoints) / 100 };
}

export const COLUMNS = ['barangay_code', 'period', 'male', 'female', 'source_reference'];
const MAX_ROWS = 1000;
// Derive a domain-specific key shared across serverless workers.
const secret = process.env.JWT_SECRET
  ? createHmac('sha256', process.env.JWT_SECRET).update('tagad:provisional-gad:preview:v1').digest()
  : randomBytes(32);
const count = z.union([z.number(), z.string().regex(/^\d+$/, 'Use a nonnegative whole number')])
  .transform(Number).pipe(z.number().int().min(0).max(2147483647));
const rowSchema = z.object({
  barangay_code: z.string().trim().min(1).max(50),
  period: z.string().trim().regex(/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/, 'Use YYYY, YYYY-Q1 to Q4, or YYYY-MM'),
  male: count, female: count,
  source_reference: z.string().trim().min(1).max(1000),
}).strict();
export type EntryRow = z.infer<typeof rowSchema>;
const seriesSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9][A-Z0-9_-]{1,79}$/),
  name: z.string().trim().min(1).max(200),
  sourceReference: z.string().trim().min(1).max(1000),
}).strict();
type Db = PrismaClient | Prisma.TransactionClient;
type Actor = { id: string; role: string; officeId: string; barangayId: string | null };
type RowResult = { rowNumber: number; input: unknown; row?: EntryRow; barangayId?: string; errors: string[] };

export function validateEntryRows(input: unknown): RowResult[] {
  if (!Array.isArray(input) || !input.length || input.length > MAX_ROWS) throw new ValidationError('Provide 1–1000 rows.');
  const seen = new Map<string, number>();
  const results: RowResult[] = input.map((raw, index) => {
    const parsed = rowSchema.safeParse(raw);
    if (!parsed.success) return { rowNumber: index + 1, input: raw, errors: parsed.error.issues.map(e => e.path.join('.') + ': ' + e.message) };
    return { rowNumber: index + 1, input: raw, row: parsed.data, errors: [] };
  });
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (!r.row) continue;
    const key = JSON.stringify([r.row.barangay_code, r.row.period]);
    const previous = seen.get(key);
    if (previous !== undefined) {
      const same = r.row.male === results[previous].row!.male && r.row.female === results[previous].row!.female && r.row.source_reference === results[previous].row!.source_reference;
      const message = same ? 'Duplicate barangay and period in this input. Keep one row for this coordinate.' : 'Conflicting values for the same barangay and period in this input. Reconcile counts and source reference before previewing again.';
      r.errors.push(message);
      results[previous].errors.push(message);
    } else seen.set(key, i);
  }
  return results;
}

export async function parseEntryFile(file: { originalname: string; buffer: Buffer }) {
  if (file.buffer.length > 2 * 1024 * 1024) throw new ValidationError('File exceeds 2 MB.');
  const extension = file.originalname.toLowerCase().split('.').pop();
  let headers: string[] = [], rows: unknown[][] = [], rowNumbers: number[] = [];
  if (extension === 'csv') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
    const parsed = parseCsv(text, { headerRow: 1, headerRowCount: 1 });
    headers = parsed.headers; rows = parsed.rows; rowNumbers = parsed.rowNumbers;
  } else if (extension === 'xlsx') {
    if (file.buffer[0] !== 0x50 || file.buffer[1] !== 0x4b) throw new ValidationError('Invalid XLSX file.');
    validateXlsxArchive(file.buffer);
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer as any);
    if (workbook.worksheets.length !== 1) throw new ValidationError('Use exactly one worksheet.');
    for (const sheet of workbook.worksheets) {
      if (sheet.rowCount > MAX_ROWS + 1) throw new ValidationError('Worksheet exceeds 1000 data rows.');
      sheet.eachRow({ includeEmpty: true }, row => {
        if (row.number > MAX_ROWS + 1 || row.cellCount > COLUMNS.length) throw new ValidationError('Worksheet exceeds 1000 rows or 5 columns.');
        const cells = COLUMNS.map((_, i) => row.getCell(i + 1).value ?? '');
        if (cells.some(c => typeof c !== 'string' && typeof c !== 'number')) throw new ValidationError('Formulas, dates and rich-text cells are not supported. Use plain values.');
        if (cells.some(c => String(c).length > 1000)) throw new ValidationError('Cell exceeds 1000 characters.');
        if (row.number === 1) headers = cells.map(String);
        else { rows.push(cells); rowNumbers.push(row.number); }
      });
    }
  } else throw new ValidationError('Upload a .csv or .xlsx file.');
  if (headers.length !== COLUMNS.length || headers.some((h, i) => h !== COLUMNS[i])) {
    throw new ValidationError('Columns must match the template, in order: ' + COLUMNS.join(', '));
  }
  if (!rows.length || rows.length > MAX_ROWS) throw new ValidationError('Provide 1–1000 data rows.');
  const incomplete = rows.findIndex(values => values.length !== COLUMNS.length);
  if (incomplete !== -1) throw new ValidationError(`Row ${rowNumbers[incomplete]} must contain exactly five columns. Check missing values and quote commas inside source references.`);
  return { rows: rows.map(values => Object.fromEntries(COLUMNS.map((c, i) => [c, values[i] ?? '']))), rowNumbers };
}

// Bound decompression before ExcelJS caches shared strings. Reject ZIP64 and
// archives whose central-directory sizes exceed this small intake budget.
export function validateXlsxArchive(buffer: Buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new ValidationError('Invalid XLSX ZIP directory.');
  const entries = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16), total = 0;
  if (entries > 100 || buffer.readUInt16LE(end + 4) !== 0) throw new ValidationError('Unsupported XLSX archive.');
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) throw new ValidationError('Invalid XLSX ZIP entry.');
    total += buffer.readUInt32LE(offset + 24);
    if (total > 10 * 1024 * 1024) throw new ValidationError('Expanded workbook exceeds 10 MB.');
    const local = buffer.readUInt32LE(offset + 42);
    const size = buffer.readUInt32LE(offset + 20);
    const method = buffer.readUInt16LE(offset + 10);
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50 || (buffer.readUInt16LE(offset + 8) & 1)) throw new ValidationError('Invalid or encrypted XLSX entry.');
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    if (start + size > end || ![0, 8].includes(method)) throw new ValidationError('Unsupported XLSX compression.');
    const bytes = buffer.subarray(start, start + size);
    const actual = method === 0 ? bytes : inflateRawSync(bytes, { maxOutputLength: Math.max(1, buffer.readUInt32LE(offset + 24)) });
    if (actual.length !== buffer.readUInt32LE(offset + 24)) throw new ValidationError('XLSX entry size mismatch.');
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
}

function sign(value: unknown) { return createHmac('sha256', secret).update(JSON.stringify(value)).digest('hex'); }
function tokenPayload(actorId: string, seriesId: string, rows: unknown, sourceFileName: string | null, expires: number) {
  return { actorId, seriesId, rows, sourceFileName, expires };
}

export class ProvisionalGadService {
  constructor(private db: PrismaClient = prisma) {}
  private async actor(db: Db, actorId: string, write = false): Promise<Actor> {
    const user = z.guid().safeParse(actorId).success
      ? await db.user.findUnique({ where: { id: actorId }, include: { office: true } })
      : null;
    if (!user?.isActive || !user.officeId || !user.office?.isActive) throw new ForbiddenError('An active account with an explicit active owning office is required.');
    if (!['SUPER_ADMIN', 'ADMIN', 'ENCODER', 'VIEWER'].includes(user.role) || (write && user.role === 'VIEWER')) throw new ForbiddenError('Your role cannot perform this action.');
    return { id: user.id, officeId: user.officeId, role: user.role, barangayId: user.barangayId };
  }
  private references(db: Db, actor: Actor) {
    return db.provisionalGadReference.findMany({
      where: { isActive: true, ...(process.env.NODE_ENV === 'test' ? {} : { isSynthetic: false }), ...(actor.barangayId ? { barangayId: actor.barangayId } : {}) },
      include: { barangay: { select: { id: true, code: true, name: true } } }, orderBy: { barangay: { name: 'asc' } },
    });
  }
  private async series(db: Db, id: string, actor: Actor) {
    if (!z.string().uuid().safeParse(id).success) throw new ValidationError('Select a valid source series.');
    const series = await db.provisionalGadSeries.findUnique({ where: { id } });
    if (!series || series.owningOfficeId !== actor.officeId) throw new ForbiddenError('Source series is unavailable in your owning office.');
    return series;
  }
  async context(actorId: string) {
    const actor = await this.actor(this.db, actorId);
    const canManageRoster = ['ADMIN', 'SUPER_ADMIN'].includes(actor.role);
    const [series, references, directory] = await Promise.all([
      this.db.provisionalGadSeries.findMany({ where: { owningOfficeId: actor.officeId }, orderBy: { name: 'asc' } }),
      this.references(this.db, actor),
      actor.barangayId || canManageRoster
        ? this.db.barangay.findMany({
          where: actor.barangayId ? { id: actor.barangayId } : {},
          select: { name: true, code: true },
        }) : Promise.resolve([]),
    ]);
    const unmatched = actor.barangayId ? [] : currentDirectory(directory).filter(b => !TALIBON_ROSTER.some(item => rosterName(item.name) === rosterName(b.name)));
    // Directory names are available for lookup before setup. Only active references
    // carry a database identity or authorize a preview, import or count.
    const pendingBarangays = TALIBON_ROSTER.filter(item => {
      if (actor.barangayId) {
        const assigned = directory[0];
        if (references.length || !assigned || rosterName(assigned.name) !== rosterName(item.name)) return false;
        if (TALIBON_ROSTER.some(other => other !== item && [other.code, other.correspondenceCode].includes(assigned.code))) return false;
      }
      return !references.some(ref => ref.barangay.code === item.code);
    }).map(({ name, code }) => ({ name, code }));
    return { series, references, pendingBarangays, unmatched: unmatched.map(b => b.name), canManageRoster, canWrite: actor.role !== 'VIEWER', owningOfficeId: actor.officeId };
  }
  async setupRoster(actorId: string, input: unknown, req?: Request) {
    const parsed = z.object({ evidence: z.string().trim().min(1).max(700) }).strict().safeParse(input);
    if (!parsed.success) throw new ValidationError('Provide the roster approval document or reference.');
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId, true);
      if (!['ADMIN', 'SUPER_ADMIN'].includes(actor.role)) throw new ForbiddenError('Only administrators can set up roster evidence.');
      const existing = await tx.barangay.findMany({ include: { provisionalReference: true } });
      const scoped = actor.barangayId ? existing.find(b => b.id === actor.barangayId) : null;
      const roster = TALIBON_ROSTER.filter(r => !actor.barangayId || (scoped && (rosterName(scoped.name) === rosterName(r.name) || [r.code, r.correspondenceCode].includes(scoped.code))));
      if (!roster.length) throw new ValidationError('Your assigned barangay does not match the PSA Talibon roster. Contact the municipal administrator.');
      // Retain the two known legacy fixtures as historical identities. Any
      // other unmatched name or approved legacy reference needs review.
      if (!scoped && existing.some(b => !TALIBON_ROSTER.some(r => rosterName(r.name) === rosterName(b.name)) &&
          (!legacySeedPlace(b) || b.provisionalReference?.isActive))) {
        throw new ConflictError('Reconcile unmatched and missing barangays with the roster custodian before setup. No changes were made.');
      }
      const audits: Parameters<typeof AuditService.auditData>[0][] = [];
      let activated = 0;
      for (const item of roster) {
        const matches = existing.filter(b => rosterName(b.name) === rosterName(item.name) || [item.code, item.correspondenceCode].includes(b.code));
        if (matches.length > 1 || (matches[0] && rosterName(matches[0].name) !== rosterName(item.name))) throw new ConflictError(`Resolve conflicting barangay records for ${item.name} before setup.`);
        const before = matches[0] ?? null;
        if (actor.barangayId && before?.id !== actor.barangayId) throw new ForbiddenError('Barangay is outside your assigned scope.');
        const barangay = before
          ? before.code === item.code && before.name === item.name ? before : await tx.barangay.update({ where: { id: before.id }, data: { code: item.code, name: item.name } })
          : await tx.barangay.create({ data: { code: item.code, name: item.name } });
        const previous = before?.provisionalReference ?? null;
        // Keep active approved evidence; repeated setup is idempotent.
        if (previous?.isActive && !previous.isSynthetic) {
          if (before?.code !== barangay.code || before?.name !== barangay.name) audits.push({ userId: actor.id, action: 'PROVISIONAL_GAD_ROSTER_CODE_UPDATED', entityType: 'Barangay', entityId: barangay.id, beforeState: before, afterState: barangay, req });
          continue;
        }
        const evidence = `${TALIBON_PSGC_SOURCE}; administrator approval: ${parsed.data.evidence}`;
        const reference = await tx.provisionalGadReference.upsert({ where: { barangayId: barangay.id }, create: { barangayId: barangay.id, evidence, isActive: true, isSynthetic: false }, update: { evidence, isActive: true, isSynthetic: false } });
        audits.push({ userId: actor.id, action: 'PROVISIONAL_GAD_ROSTER_SETUP', entityType: 'ProvisionalGadReference', entityId: barangay.id, beforeState: { barangay: before, reference: previous }, afterState: { barangay, reference }, req });
        activated++;
      }
      if (audits.length) await tx.auditLog.createMany({ data: audits.map(a => AuditService.auditData(a)) });
      return { activated, checked: roster.length };
    }, { isolationLevel: 'Serializable', timeout: 30000 });
  }
  async createSeries(actorId: string, input: unknown, req?: Request) {
    const parsed = seriesSchema.safeParse(input);
    if (!parsed.success) throw new ValidationError('Provide a unique uppercase series code (2–80 characters), name, and source reference.');
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId, true);
      const record = await tx.provisionalGadSeries.create({ data: { ...parsed.data, owningOfficeId: actor.officeId, creatorId: actor.id } });
      await AuditService.logActionTx(tx, { userId: actor.id, action: 'PROVISIONAL_GAD_SERIES_CREATED', entityType: 'ProvisionalGadSeries', entityId: record.id, afterState: record, req });
      return record;
    });
  }
  private async validate(db: Db, actor: Actor, seriesId: string, input: unknown) {
    await this.series(db, seriesId, actor);
    const results = validateEntryRows(input);
    const references = await this.references(db, actor);
    const existing = await db.provisionalGadEntry.findMany({
      where: { ...this.entryScope(actor, seriesId), OR: results.filter(r => r.row).map(r => ({ period: r.row!.period, barangay: { code: r.row!.barangay_code } })) },
      select: { id: true, barangayId: true, period: true, male: true, female: true, sourceReference: true },
    });
    for (const result of results) {
      if (!result.row) continue;
      const ref = references.find(r => r.barangay.code === result.row!.barangay_code);
      if (!ref) result.errors.push('Barangay has no active roster evidence in your authorized scope.');
      else {
        result.barangayId = ref.barangayId;
        const persisted = existing.find(e => e.barangayId === ref.barangayId && e.period === result.row!.period);
        if (persisted) {
          const same = persisted.male === result.row.male && persisted.female === result.row.female && persisted.sourceReference === result.row.source_reference;
          result.errors.push(`${same ? 'Duplicate persisted entry' : 'Conflicting persisted values'} for ${result.row.barangay_code}, ${result.row.period} (record ${persisted.id}). Overwriting is not allowed. Review Record management; remove this row from the upload or seek an authorized correction once policy is approved.`);
        }
      }
    }
    return results;
  }
  async preview(actorId: string, seriesId: string, input: unknown, sourceFileName: string | null = null) {
    const actor = await this.actor(this.db, actorId, true);
    const results = await this.validate(this.db, actor, seriesId, input);
    const rows = results.map(r => r.row ?? r.input);
    const expires = Date.now() + 15 * 60 * 1000;
    const valid = results.every(r => !r.errors.length);
    return { results, rows, sourceFileName, confirmationToken: valid ? expires + '.' + sign(tokenPayload(actorId, seriesId, rows, sourceFileName, expires)) : null };
  }
  async commit(actorId: string, input: any, req?: Request) {
    if (input?.confirmed !== true || typeof input?.confirmationToken !== 'string') throw new ValidationError('Preview and explicitly confirm the records before saving.');
    const { seriesId, rows, sourceFileName = null } = input;
    const [expiry, signature] = input.confirmationToken.split('.');
    const expires = Number(expiry);
    const expected = sign(tokenPayload(actorId, seriesId, rows, sourceFileName, expires));
    if (!Number.isFinite(expires) || expires < Date.now() || !/^[0-9a-f]{64}$/.test(signature || '') || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new ValidationError('Preview expired or changed. Preview again before saving.');
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId, true);
      const results = await this.validate(tx, actor, seriesId, rows);
      if (results.some(r => r.errors.length)) throw new ConflictError('Records changed or contain errors. Preview again.', results);
      const batchId = randomUUID();
      // One batch and its per-record audit trail must fit the same transaction,
      // even when the database is remote and a full roster is uploaded.
      const entries = await tx.provisionalGadEntry.createManyAndReturn({
        data: results.map(({ row, barangayId }) => ({
          seriesId, barangayId: barangayId!, period: row!.period, male: row!.male, female: row!.female,
          sourceReference: row!.source_reference, sourceFileName, batchId, owningOfficeId: actor.officeId, creatorId: actor.id,
        })),
      });
      await tx.auditLog.createMany({ data: entries.map(entry => AuditService.auditData({
        userId: actor.id, action: 'PROVISIONAL_GAD_ENTRY_CREATED', entityType: 'ProvisionalGadEntry',
        entityId: entry.id, afterState: entry, req,
      })) });
      return { inserted: results.length, batchId };
    }, { isolationLevel: 'Serializable', timeout: 30000 });
  }
  async statistics(actorId: string, seriesId: string, period: string, barangayIds?: string[]) {
    if (typeof period !== 'string' || period.trim() !== period || !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period)) throw new ValidationError('Select one valid reporting period.');
    const actor = await this.actor(this.db, actorId);
    const series = await this.series(this.db, seriesId, actor);
    const selection = validateBarangayIds(barangayIds);
    // Discover only authorized identities, including retained historical records.
    // Validate every requested ID before querying counts; never widen entryScope.
    const [authorizedReferences, historical] = await Promise.all([
      this.references(this.db, actor),
      this.db.provisionalGadEntry.findMany({
        where: { ...this.entryScope(actor, seriesId), period },
        select: { barangayId: true, barangay: { select: { code: true, name: true } } },
      }),
    ]);
    const options = new Map(authorizedReferences.map(r => [r.barangayId, { barangayId: r.barangayId, ...r.barangay, eligible: true }]));
    for (const row of historical) if (!options.has(row.barangayId)) options.set(row.barangayId, { barangayId: row.barangayId, id: row.barangayId, ...row.barangay, eligible: false });
    if (selection?.some(id => !options.has(id))) throw new ForbiddenError('One or more selected barangays are unavailable in your authorized source and period.');
    const references = authorizedReferences.filter(r => selection === undefined || selection.includes(r.barangayId));
    const entries = await this.db.provisionalGadEntry.findMany({ where: { ...this.entryScope(actor, seriesId), period,
      ...(selection === undefined ? {} : { AND: [{ barangayId: { in: selection } }] }),
    }, include: { barangay: { select: { id: true, code: true, name: true, provisionalReference: { select: { isSynthetic: true } } } } } });
    const ids = new Set([...references.map(r => r.barangayId), ...entries.map(e => e.barangayId)]);
    const rows = [...ids].map(id => {
      const entry = entries.find(e => e.barangayId === id);
      const ref = references.find(r => r.barangayId === id);
      return { barangayId: id, code: entry?.barangay.code ?? ref!.barangay.code, name: entry?.barangay.name ?? ref!.barangay.name, isSynthetic: entry?.barangay.provisionalReference?.isSynthetic ?? ref?.isSynthetic ?? false,
        eligible: !!ref, male: entry?.male ?? null, female: entry?.female ?? null,
        percentages: entry ? shares(entry.male, entry.female) : null,
        total: entry ? entry.male + entry.female : null, sourceReference: entry?.sourceReference ?? null };
    }).sort((a, b) => a.name.localeCompare(b.name) || a.barangayId.localeCompare(b.barangayId));
    const missing = rows.filter(r => r.total === null).length;
    const male = entries.reduce((sum, e) => sum + e.male, 0);
    const female = entries.reduce((sum, e) => sum + e.female, 0);
    const reported = new Set(rows.filter(r => r.eligible && !r.isSynthetic && r.total !== null).map(r => r.code));
    const completeMunicipalCoverage = !actor.barangayId && rows.length === TALIBON_ROSTER.length &&
      TALIBON_ROSTER.every(r => reported.has(r.code));
    return { series, period, rows, selection: { barangayIds: selection ?? null },
      availableBarangays: [...options.values()].map(({ barangayId, code, name, eligible }) => ({ barangayId, code, name, eligible })).sort((a, b) => a.name.localeCompare(b.name) || a.barangayId.localeCompare(b.barangayId)),
      scope: { owningOfficeId: actor.officeId, barangayId: actor.barangayId },
      coverage: { eligible: references.length, recorded: entries.length, missing, recordedEligible: rows.filter(r => r.eligible && r.total !== null).length, inactiveRecorded: rows.filter(r => !r.eligible && r.total !== null).length },
      totals: entries.length ? { male, female, total: male + female } : null,
      percentages: shares(male, female), completeMunicipalCoverage, missing };
  }
  private entryScope(actor: Actor, seriesId: string): Prisma.ProvisionalGadEntryWhereInput {
    return { seriesId, owningOfficeId: actor.officeId, ...(actor.barangayId ? { barangayId: actor.barangayId } : {}), ...(process.env.NODE_ENV === 'test' ? {} : { NOT: { barangay: { provisionalReference: { isSynthetic: true } } } }) };
  }
  private async managementScope(db: Db, actor: Actor, input: unknown) {
    const filter = managementFilters(input);
    const series = await this.series(db, filter.seriesId, actor);
    if (filter.barangayId && actor.barangayId && filter.barangayId !== actor.barangayId) throw new ForbiddenError('Barangay is unavailable in your authorized scope.');
    const references = await this.references(db, actor);
    const historical = await db.provisionalGadEntry.findMany({ where: this.entryScope(actor, filter.seriesId), distinct: ['barangayId'], select: { barangay: { select: { id: true, code: true, name: true } } } });
    const options = new Map(references.map(ref => [ref.barangayId, ref.barangay]));
    for (const row of historical) options.set(row.barangay.id, row.barangay);
    if (filter.barangayId && !options.has(filter.barangayId)) throw new ForbiddenError('Barangay is unavailable in your authorized scope.');
    if (filter.barangayIds?.some(id => !options.has(id))) throw new ForbiddenError('Barangay is unavailable in your authorized scope.');
    const availableBarangays = [...options.values()].sort((a, b) => a.name.localeCompare(b.name));
    const origin: Prisma.ProvisionalGadEntryWhereInput = filter.origin === 'manual' ? { sourceFileName: null }
      : filter.origin === 'csv' || filter.origin === 'xlsx' ? { sourceFileName: { endsWith: '.' + filter.origin, mode: 'insensitive' } }
      : filter.origin === 'other' ? { sourceFileName: { not: null }, NOT: [{ sourceFileName: { endsWith: '.csv', mode: 'insensitive' } }, { sourceFileName: { endsWith: '.xlsx', mode: 'insensitive' } }] } : {};
    const where: Prisma.ProvisionalGadEntryWhereInput = { ...this.entryScope(actor, filter.seriesId),
      ...(filter.period ? { period: filter.period } : {}), ...(filter.batchId ? { batchId: filter.batchId } : {}),
      AND: [origin, ...(filter.barangayIds === undefined ? [] : [{ barangayId: { in: filter.barangayIds } }]), ...(filter.search ? [{ OR: [
        { sourceReference: { contains: filter.search, mode: 'insensitive' as const } },
        { sourceFileName: { contains: filter.search, mode: 'insensitive' as const } },
        { barangay: { name: { contains: filter.search, mode: 'insensitive' as const } } },
        { barangay: { code: { contains: filter.search, mode: 'insensitive' as const } } },
      ] }] : []), ...(filter.barangayId ? [{ barangayId: filter.barangayId }] : [])],
    };
    return { filter, series, where, availableBarangays };
  }
  async records(actorId: string, input: unknown) {
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId);
      const { filter, series, where, availableBarangays } = await this.managementScope(tx, actor, input);
      const total = await tx.provisionalGadEntry.count({ where });
      const rows = await tx.provisionalGadEntry.findMany({ where, skip: (filter.page - 1) * filter.limit, take: filter.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: { barangay: { select: { id: true, code: true, name: true } } },
      });
      // Fetch only creation metadata for already-authorized page identities. Never return raw audit snapshots, IPs or user agents.
      const audits = rows.length ? await tx.auditLog.findMany({
        where: { entityType: 'ProvisionalGadEntry', action: 'PROVISIONAL_GAD_ENTRY_CREATED', entityId: { in: rows.map(row => row.id) } },
        select: { id: true, entityId: true, userId: true, createdAt: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }) : [];
      return { series, availableBarangays, rows: rows.map(row => ({ ...row, origin: entryOrigin(row.sourceFileName), creationAudit: audits.find(a => a.entityId === row.id) ?? null })),
        pagination: { page: filter.page, limit: filter.limit, total, totalPages: Math.ceil(total / filter.limit) }, correctionsEnabled: false };
    }, { isolationLevel: 'RepeatableRead' });
  }
  async importHistory(actorId: string, input: unknown) {
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId);
      const { filter, series, where, availableBarangays } = await this.managementScope(tx, actor, input);
      // This is a scoped projection of persisted entries, not a fabricated import-job ledger.
      const scoped = { ...where, sourceFileName: { not: null } };
      const groups = await tx.provisionalGadEntry.groupBy({ by: ['batchId'], where: scoped,
        _count: { _all: true }, _min: { createdAt: true }, _max: { createdAt: true },
        orderBy: [{ _max: { createdAt: 'desc' } }, { batchId: 'asc' }], skip: (filter.page - 1) * filter.limit, take: filter.limit,
      });
      const counts = await tx.provisionalGadEntry.groupBy({ by: ['batchId'], where: scoped });
      // Keep every filter in force when looking up the files on this page.
      const files = groups.length ? await tx.provisionalGadEntry.groupBy({
        by: ['batchId', 'sourceFileName', 'creatorId'],
        where: { AND: [scoped, { batchId: { in: groups.map(group => group.batchId) } }] },
      }) : [];
      const byBatch = new Map<string, { sourceFileName: string | null; creatorId: string }[]>();
      for (const { batchId, sourceFileName, creatorId } of files) {
        const provenance = byBatch.get(batchId) ?? [];
        provenance.push({ sourceFileName, creatorId });
        byBatch.set(batchId, provenance);
      }
      const rows = groups.map(group => ({
        batchId: group.batchId, status: 'Persisted' as const, visibleRecords: group._count._all,
        firstCreatedAt: group._min.createdAt, lastCreatedAt: group._max.createdAt,
        provenance: byBatch.get(group.batchId) ?? [],
      }));
      return { series, availableBarangays, rows, pagination: { page: filter.page, limit: filter.limit, total: counts.length, totalPages: Math.ceil(counts.length / filter.limit) } };
    }, { isolationLevel: 'RepeatableRead' });
  }
  // Trends use a fixed, active roster so a retired reference cannot change
  // the comparison group between periods. Never combine time granularities.
  async trends(actorId: string, seriesId: string, interval: unknown, barangayIds?: string[]) {
    if (interval !== 'year' && interval !== 'quarter' && interval !== 'month') {
      throw new ValidationError('Select year, quarter or month for the trend interval.');
    }
    const actor = await this.actor(this.db, actorId);
    const series = await this.series(this.db, seriesId, actor);
    const references = await this.references(this.db, actor);
    const eligible = new Set(references.map(r => r.barangayId));
    const ids = validateBarangayIds(barangayIds) ?? [...eligible];
    if (ids.some(id => !eligible.has(id))) throw new ForbiddenError('Select only active barangays in your authorized scope.');
    const groups = await this.db.provisionalGadEntry.groupBy({
      by: ['period'], orderBy: { period: 'asc' },
      where: { ...this.entryScope(actor, seriesId), AND: [{ barangayId: { in: ids } }] },
      _sum: { male: true, female: true }, _count: { _all: true },
    });
    const pattern = { year: /^\d{4}$/, quarter: /^\d{4}-Q[1-4]$/, month: /^\d{4}-(0[1-9]|1[0-2])$/ }[interval];
    const points = groups.filter(g => pattern.test(g.period)).map(g => {
      const male = g._sum.male!, female = g._sum.female!;
      return { period: g.period, totals: { male, female, total: male + female }, percentages: shares(male, female),
        recorded: g._count._all, missing: ids.length - g._count._all };
    });
    return { series, interval, barangayIds: ids, eligible: ids.length, points };
  }
  async publicationStatus(actorId: string, query: unknown) {
    const actor = await this.actor(this.db, actorId);
    if (actor.barangayId) throw new ForbiddenError();
    const key = reportKey.safeParse(query);
    if (!key.success) throw new ValidationError('Choose a report and one period.');
    await this.series(this.db, key.data.seriesId, actor);
    const release = await this.db.populationRelease.findFirst({
      where: { ...key.data, owningOfficeId: actor.officeId, withdrawnAt: null },
      select: { id: true, publishedAt: true, snapshot: true },
    });
    return { canPublish: actor.role === 'SUPER_ADMIN', release: release && {
      id: release.id, publishedAt: release.publishedAt, reported: publishedCount(release.snapshot),
    } };
  }

  async changePublication(actorId: string, input: unknown, req?: Request) {
    return this.db.$transaction(async tx => {
      const actor = await this.actor(tx, actorId, true);
      if (actor.role !== 'SUPER_ADMIN' || actor.barangayId) throw new ForbiddenError('Only a municipal super admin can change public reports.');
      const result = releaseAction.safeParse(input);
      if (!result.success) throw new ValidationError('Review the barangay list and confirm approval for at least one submitted count.');
      const change = result.data;
      const scope = { seriesId: change.seriesId, period: change.period, owningOfficeId: actor.officeId };
      await this.series(tx, scope.seriesId, actor);
      const previousId = change.action === 'withdraw' ? change.releaseId : change.replaceReleaseId;
      if (previousId) {
        const updated = await tx.populationRelease.updateMany({
          where: { ...scope, id: previousId, withdrawnAt: null },
          data: { withdrawnAt: new Date(), withdrawnBy: actor.id },
        });
        if (updated.count !== 1) throw new ConflictError('This release has changed. Refresh and check its status.');
        await AuditService.logActionTx(tx, { userId: actor.id, action: 'POPULATION_WITHDRAWN',
          entityType: 'PopulationRelease', entityId: previousId, afterState: scope, req });
      }
      if (change.action === 'withdraw') return { release: null };

      // Rebuild from trusted records in the write transaction. The client's
      // values are only a check that the approved figures are still current.
      const entries = await tx.provisionalGadEntry.findMany({
        where: scope,
        select: { male: true, female: true, barangayId: true },
      });
      const refs = await this.references(tx, actor);
      if (!entries.length || refs.length !== TALIBON_ROSTER.length ||
          entries.some(entry => !refs.some(ref => ref.barangayId === entry.barangayId))) {
        throw new ConflictError('Check the active barangay list and make sure at least one barangay has reported.');
      }
      const snapshot = TALIBON_ROSTER.map(({ name, code }) => {
        const ref = refs.find(item => item.barangay.code === code);
        const entry = entries.find(row => row.barangayId === ref?.barangayId);
        const reviewed = change.rows.find(row => row.code === code);
        const male = entry?.male ?? null;
        const female = entry?.female ?? null;
        if (!ref || ref.barangay.name !== name || ref.isSynthetic ||
            reviewed?.male !== male || reviewed?.female !== female) {
          throw new ConflictError('Check the barangay list and review the latest counts before publishing.');
        }
        return { code, male, female };
      });
      const release = await tx.populationRelease.create({
        data: { ...scope, snapshot, publishedBy: actor.id },
        select: { id: true, publishedAt: true },
      });
      await AuditService.logActionTx(tx, { userId: actor.id, action: 'POPULATION_PUBLISHED',
        entityType: 'PopulationRelease', entityId: release.id,
        afterState: { ...scope, approved: true, reported: entries.length, previousId }, req });
      return { release: { ...release, reported: entries.length } };
    }, { isolationLevel: 'Serializable' });
  }

  async periods(actorId: string, seriesId: string) {
    const actor = await this.actor(this.db, actorId);
    await this.series(this.db, seriesId, actor);
    const rows = await this.db.provisionalGadEntry.groupBy({
      by: ['period'], where: this.entryScope(actor, seriesId), orderBy: { period: 'desc' },
    });
    return rows.map(row => row.period);
  }
  async exportCsv(actorId: string, seriesId: string, period: string, req?: Request, barangayIds?: string[]) {
    const stats = await this.statistics(actorId, seriesId, period, barangayIds);
    const csv = statisticsCsv(stats);
    await this.db.$transaction(tx => AuditService.logActionTx(tx, {
      userId: actorId, action: 'PROVISIONAL_GAD_EXPORT', entityType: 'ProvisionalGadSeries', entityId: seriesId,
      afterState: { period, scope: stats.scope, selection: stats.selection, coverage: stats.coverage, rowCount: stats.rows.length, format: 'csv' }, req,
    }));
    // Only allowlisted characters enter the response header, even for legacy codes.
    const code = stats.series.code.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'series';
    return { csv, filename: `gad-provisional-${code}-${period}.csv` };
  }
}

export function provisionalError(error: any): AppError {
  if (error instanceof AppError) return error;
  if (error?.code === 'P2002' || error?.code === 'P2034') return new ConflictError('Duplicate or concurrent submission. Nothing was saved; preview again.');
  return new AppError('Provisional data storage is unavailable. No save was confirmed. Retry after checking the connection.', 503, 'PROVISIONAL_STORAGE_UNAVAILABLE');
}
