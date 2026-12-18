import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';

export function BarangayApproval({ open, onClose, unmatched, onConfirm }: {
  open: boolean;
  onClose: () => void;
  unmatched: string[];
  onConfirm: (evidence: string) => Promise<void>;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
    <DialogContent className="portal-theme management-dialog sm:max-w-lg" initialFocus={field} showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>Confirm the barangay list</DialogTitle>
        <DialogDescription>
          This is a one-time step for your office. Check the <a href="https://psa.gov.ph/classification/psgc/barangays/0701243000" target="_blank" rel="noreferrer">Talibon barangay list</a>.
          Only continue if your office has already approved it.
        </DialogDescription>
      </DialogHeader>
      {!!unmatched.length && <p className="rounded-lg bg-muted p-3">These names need a separate check and will stay separate from the list. {unmatched.join(', ')}</p>}
      <form className="grid gap-4" onSubmit={async event => {
        event.preventDefault();
        if (busy || !evidence.trim()) return;
        setBusy(true);
        setError('');
        try {
          await onConfirm(evidence.trim());
          setEvidence('');
          onClose();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not confirm the list. Try again.');
        } finally { setBusy(false); }
      }}>
        <label className="grid gap-2 font-medium">Approval document title or number
          <Input ref={field} required maxLength={700} disabled={busy} value={evidence} onChange={event => setEvidence(event.target.value)} />
        </label>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !evidence.trim()}>{busy ? 'Saving…' : 'Save barangay list'}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
