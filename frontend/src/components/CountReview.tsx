import { useEffect, useRef } from 'react';
import { ArrowLeft, Check, FileCheck2 } from 'lucide-react';
import { Button } from './ui/button';

export type Row = { barangay_code: string; period: string; male: string | number; female: string | number; source_reference: string };
export type Preview = {
  rows: Row[];
  sourceFileName: string | null;
  confirmationToken: string | null;
  results: { rowNumber: number; input: Row; row?: Row; errors: string[] }[];
};

export function EntrySteps({ step }: { step: number }) {
  return <ol className="entry-steps" aria-label="Steps to save counts">
    {['Enter', 'Review', 'Saved'].map((label, index) =>
      <li key={label} aria-current={index === step ? 'step' : undefined} className={index <= step ? 'reached' : ''}>
        <span>{index < step ? <Check size={15} aria-hidden /> : index + 1}</span>{label}
      </li>)}
  </ol>;
}

function reviewErrors(errors: string[]) {
  return errors.map(message => message
    .replace('Barangay has no active roster evidence in your authorized scope.', 'This barangay is not on your active list. Check the code or ask an administrator.')
    .replace('Duplicate persisted entry', 'These counts are already saved')
    .replace('Conflicting persisted values', 'Different counts are already saved')
    .replace('Overwriting is not allowed. Review Record management; remove this row from the upload or seek an authorized correction once policy is approved.', 'Check Saved records. You cannot replace a saved entry.')
  ).join(' ');
}

export function CountReview({ preview, source, barangay, busy, onEdit, onSave }: {
  preview: Preview; source: string; barangay?: string; busy: boolean; onEdit: () => void; onSave: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [preview]);
  const count = preview.results.length;
  const errors = preview.results.filter(result => result.errors.length).length;
  const blocked = !preview.confirmationToken || !!errors || !count;
  const single = !preview.sourceFileName && count === 1 ? preview.results[0] : null;
  const entry = single?.row ?? single?.input;
  return <section className="grid min-w-0 gap-4" aria-label="Entry preview">
    <h3 ref={heading} tabIndex={-1} className="flex items-center gap-2 text-xl font-semibold">
      <FileCheck2 aria-hidden className="shrink-0 text-primary" />Review before saving
    </h3>
    <p className="wrap-anywhere text-muted-foreground">{source}{preview.sourceFileName && ` · ${preview.sourceFileName} · ${count - errors} ready, ${errors} with errors`}</p>
    {entry && single ? <>
      <dl className="entry-recap">
        <div><dt>Barangay</dt><dd>{barangay} ({entry.barangay_code})</dd></div>
        <div><dt>Reporting period</dt><dd>{entry.period}</dd></div>
        <div><dt>Male</dt><dd>{Number(entry.male).toLocaleString()}</dd></div>
        <div><dt>Female</dt><dd>{Number(entry.female).toLocaleString()}</dd></div>
        <div><dt>Total</dt><dd>{(Number(entry.male) + Number(entry.female)).toLocaleString()}</dd></div>
        {entry.source_reference !== source && <div><dt>Document</dt><dd>{entry.source_reference}</dd></div>}
      </dl>
      {single.errors.length > 0 && <p role="alert">{reviewErrors(single.errors)}</p>}
    </> : <div className="max-h-96 overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="Preview rows">
      <table className="w-full text-sm [&_td]:p-2"><caption className="sr-only">File preview</caption>
        <thead className="sticky top-0 bg-muted"><tr>{['Row', 'Barangay code', 'Period', 'Male', 'Female', 'Total', 'Document', 'Check'].map(title =>
          <th scope="col" className="p-2 text-left" key={title}>{title}</th>)}</tr></thead>
        <tbody>{preview.results.map(result => {
          const row = result.row ?? result.input;
          return <tr key={result.rowNumber} className={result.errors.length ? 'border-t bg-destructive/10' : 'border-t'}>
            <td>{result.rowNumber}</td><td>{String(row.barangay_code ?? '')}</td><td className="whitespace-nowrap">{String(row.period ?? '')}</td>
            <td>{String(row.male ?? '')}</td><td>{String(row.female ?? '')}</td>
            <td>{result.row ? (Number(row.male) + Number(row.female)).toLocaleString() : '—'}</td>
            <td className="max-w-xs wrap-anywhere">{String(row.source_reference ?? '')}</td><td>{reviewErrors(result.errors) || 'Ready'}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <p className="text-muted-foreground">{blocked ? 'Check the errors and preview again.' : 'Saving keeps existing records unchanged.'} Counts have not been saved yet.</p>
    <div className="flex flex-wrap justify-between gap-3">
      <Button variant="outline" disabled={busy} onClick={onEdit}><ArrowLeft aria-hidden />{single ? 'Edit counts' : 'Back to file'}</Button>
      <Button disabled={busy || blocked} onClick={onSave}><Check aria-hidden />{busy ? 'Saving…' : `Confirm and save ${count} ${count === 1 ? 'record' : 'records'}`}</Button>
    </div>
  </section>;
}
