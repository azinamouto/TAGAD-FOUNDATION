import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware';
import { sendSuccess, sendError } from '../lib/response';
import { isDatabaseConnected } from '../lib/prisma';
import { ValidationError } from '../lib/errors';
import { parseBarangaySelection } from '../lib/gadBarangaySelection';
import { ProvisionalGadService, parseEntryFile, provisionalError, COLUMNS } from '../services/ProvisionalGadService';

export const provisionalGadService = new ProvisionalGadService();
const router = Router();
// Bound authentication, upload parsing and database work per IP.
router.use(rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false }));
router.use((_req, res, next) => {
  if (!isDatabaseConnected()) return sendError(res, provisionalError(new Error('Database unavailable')));
  next();
});
router.use(requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
function selection(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new ValidationError('Select exactly one source series and reporting period.');
  return value;
}
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 2, fieldSize: 1024 } }).single('file');
router.get('/context', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.context(req.user!.id)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.post('/roster', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.setupRoster(req.user!.id, req.body, req)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.post('/series', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.createSeries(req.user!.id, req.body, req)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/template', async (req, res) => {
  try {
    if (req.query.format === 'xlsx') {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('GAD-SDD');
      sheet.addRow(COLUMNS);
      sheet.columns.forEach(column => { column.width = 24; column.numFmt = '@'; });
      sheet.getRow(1).font = { bold: true };
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="gad-barangay-template.xlsx"');
      res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
    } else {
      if (req.query.format !== undefined && req.query.format !== 'csv') throw new ValidationError('Choose CSV or XLSX template.');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="gad-barangay-template.csv"');
      res.send(COLUMNS.join(',') + '\r\n');
    }
  } catch (error) { sendError(res, provisionalError(error)); }
});
router.post('/preview', (req, res, next) => upload(req, res, error => {
  if (error) return sendError(res, new ValidationError('Upload failed. Use one CSV/XLSX file up to 2 MB.'));
  next();
}), async (req: AuthenticatedRequest, res) => {
  try {
    let rows = req.body.rows, rowNumbers: number[] | undefined;
    if (req.file) {
      try { const parsed = await parseEntryFile(req.file); rows = parsed.rows; rowNumbers = parsed.rowNumbers; }
      catch (error) { return sendError(res, error instanceof ValidationError ? error : new ValidationError('Malformed CSV/XLSX file. Use the template and plain values.')); }
    }
    const result = await provisionalGadService.preview(req.user!.id, req.body.seriesId, rows, req.file ? req.file.originalname.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 255) : null);
    if (rowNumbers) result.results.forEach((row, i) => { row.rowNumber = rowNumbers![i]; });
    sendSuccess(res, result);
  } catch (error) { sendError(res, provisionalError(error)); }
});
router.post('/commit', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.commit(req.user!.id, req.body, req)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/statistics', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.statistics(req.user!.id, selection(req.query.seriesId), selection(req.query.period), parseBarangaySelection(req.query.barangayIds))); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/publication', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.publicationStatus(req.user!.id, req.query)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.post('/publication', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.changePublication(req.user!.id, req.body, req)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/trends', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.trends(req.user!.id, selection(req.query.seriesId), req.query.interval, parseBarangaySelection(req.query.barangayIds))); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/periods', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.periods(req.user!.id, selection(req.query.seriesId))); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/records', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.records(req.user!.id, req.query)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/imports', async (req: AuthenticatedRequest, res) => {
  try { sendSuccess(res, await provisionalGadService.importHistory(req.user!.id, req.query)); }
  catch (error) { sendError(res, provisionalError(error)); }
});
router.get('/export', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.query.format !== undefined && req.query.format !== 'csv') throw new ValidationError('Only CSV export is supported.');
    const result = await provisionalGadService.exportCsv(req.user!.id, selection(req.query.seriesId), selection(req.query.period), req, parseBarangaySelection(req.query.barangayIds));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.csv);
  } catch (error) { sendError(res, provisionalError(error)); }
});
export default router;
