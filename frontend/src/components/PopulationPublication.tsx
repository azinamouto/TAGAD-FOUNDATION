import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, LockKeyhole } from 'lucide-react';
import api from '../api/axios';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

type Status = { canPublish: boolean; release: { id: string; publishedAt: string } | null };
type Row = { code: string; name: string; male: number | null; female: number | null };
type Props = {
  seriesId: string; reportName: string; period: string; rows: Row[]; complete: boolean; missing: number;
};

// Mounted with a fresh key for every report/period so approval never follows a filter change.
export function PopulationPublication({ seriesId, reportName, period, rows, complete, missing }: Props) {
  const [status, setStatus] = useState<Status | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setStatus(null);
    api.get('/provisional-gad/publication', { params: { seriesId, period }, signal: controller.signal })
      .then(({ data }) => {
        if (typeof data.data?.canPublish !== 'boolean') throw new Error();
        if (!controller.signal.aborted) setStatus(data.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError('Could not check public visibility.'); });
    return () => controller.abort();
  }, [seriesId, period, revision]);

  const release = status?.release;
  const close = () => { setOpen(false); setApproved(false); };
  async function confirm() {
    if (!status?.canPublish || busy || (!release && (!complete || !approved))) return;
    setBusy(true);
    try {
      const action = release ? { action: 'withdraw', releaseId: release.id, confirmed: true }
        : { action: 'publish', approved, rows: rows.map(({ code, male, female }) => ({ code, male, female })) };
      const { data } = await api.post('/provisional-gad/publication', { seriesId, period, ...action });
      setStatus({ ...status, release: data.data.release });
    } catch (e: any) {
      setStatus(null);
      setError(e.response?.data?.error?.message || 'Could not confirm the change. Check public visibility again.');
    } finally { close(); setBusy(false); }
  }

  if (error) return <div role="alert">{error} <Button variant="outline" onClick={() => setRevision(n => n + 1)}>Check again</Button></div>;
  if (!status) return <p role="status">Checking public visibility…</p>;
  return <section className="gad-report-controls flex flex-wrap items-center gap-3 rounded-xl bg-muted p-4" aria-label="Public visibility">
    {release ? <Globe aria-hidden className="text-primary" /> : <LockKeyhole aria-hidden className="text-muted-foreground" />}
    <div className="min-w-0 flex-1 basis-52 text-sm" aria-live="polite">
      <p className="font-semibold">{release ? 'Published on Demographics' : 'Private report'}</p>
      {release ? <Link className="analytics-text-link" to={'/demographics?release=' + release.id}>View public counts</Link>
        : <p className="text-muted-foreground">{!complete
          ? missing > 0 ? `Waiting for ${missing} more ${missing === 1 ? 'barangay' : 'barangays'}. All 25 must report before a super admin can publish.`
            : 'Publishing requires all 25 active Talibon barangays for the same period.'
          : 'Only a super admin can publish after confirming approval.'}</p>}
    </div>
    {status.canPublish && (release || complete) && <Button variant={release ? 'outline' : 'default'} onClick={() => setOpen(true)}>
      {release ? 'Unpublish' : 'Review for publication'}
    </Button>}
    <Dialog open={open} onOpenChange={next => { if (!next && !busy) close(); }}>
      <DialogContent className="portal-theme management-dialog sm:max-w-lg" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{release ? 'Remove public counts?' : 'Publish all 25 barangays?'}</DialogTitle>
          <DialogDescription>{release ? 'The public page will stop showing this report. Saved office records will stay in place.'
            : 'Anyone can see the period, barangay names and counts. Report titles, documents and staff details stay private.'}</DialogDescription>
        </DialogHeader>
        <p className="wrap-anywhere font-semibold">{reportName} · {period}</p>
        {!release && <>
          <div className="max-h-52 overflow-y-auto rounded-xl border" tabIndex={0} role="region" aria-label="Counts to publish">
            <table className="analytics-table"><thead className="sticky top-0"><tr><th>Barangay</th><th>Male</th><th>Female</th></tr></thead>
              <tbody>{rows.map(row => <tr key={row.code}><th scope="row">{row.name}</th><td>{row.male?.toLocaleString()}</td><td>{row.female?.toLocaleString()}</td></tr>)}</tbody>
            </table>
          </div>
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0" disabled={busy} checked={approved} onChange={e => setApproved(e.target.checked)} />
            I confirm these counts for {period} have been approved for public release.
          </label>
        </>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button disabled={busy || (!release && !approved)} onClick={confirm}>
            {busy ? 'Saving…' : release ? 'Confirm unpublish' : 'Publish counts'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
