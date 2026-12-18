import { useId, useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

export type BarangayOption = { barangayId: string; code?: string; name: string; eligible: boolean };

export function BarangaySelection({ options, value, onChange, disabled = false }: {
  options: BarangayOption[]; value: string[] | null; onChange: (value: string[] | null) => void; disabled?: boolean;
}) {
  const [search, setSearch] = useState('');
  const id = useId();
  const selected = value ?? options.map(option => option.barangayId);
  const query = search.trim().toLocaleLowerCase();
  const visible = options.filter(option => `${option.name} ${option.code ?? ''}`.toLocaleLowerCase().includes(query));
  return <details className="barangay-picker">
    <summary>{value === null ? 'All available barangays' : selected.length === 1 ? options.find(o => o.barangayId === selected[0])?.name || '1 barangay' : `${selected.length} barangays selected`} · Change</summary>
    <fieldset disabled={disabled} className="min-w-0 rounded-lg border p-4 space-y-3" aria-describedby={id}>
    <legend className="px-1 font-semibold">Barangay selection</legend>
    <label className="block space-y-1">Search barangays<Input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or code" /></label>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => onChange(null)}>Select All</Button>
      <Button type="button" variant="outline" onClick={() => onChange([])}>Clear Selection</Button>
    </div>
    <p id={id} className="text-sm text-muted-foreground">Changing the source or period selects all available barangays again.</p>
    <p role="status" aria-atomic="true">{value === null ? 'All authorized barangays' : value.length === 0 ? 'No barangays selected' : value.length === 1 ? 'Single-barangay view' : 'Multi-barangay view'} · {selected.length} selected</p>
    {query && visible.length > 0 && <Button type="button" variant="outline" onClick={() => onChange([...new Set([...selected, ...visible.map(option => option.barangayId)])])}>Add search results to selection</Button>}
    <div className="barangay-options max-h-60 overflow-y-auto">
      {visible.map(option => <label key={option.barangayId} className="flex min-h-11 items-center gap-3 rounded px-2 py-2 focus-within:ring-2 focus-within:ring-ring">
        <input type="checkbox" className="h-4 w-4 shrink-0" checked={selected.includes(option.barangayId)} onChange={e => onChange(e.target.checked ? [...selected, option.barangayId] : selected.filter(id => id !== option.barangayId))} />
        <span className="min-w-0 break-words">{option.name}{option.code ? ` (${option.code})` : ''}{!option.eligible && ' (reference inactive)'}</span>
      </label>)}
      {visible.length === 0 && <p>{options.length ? 'No barangays match your search.' : 'No barangays are available for this source and period.'}</p>}
    </div>
  </fieldset></details>;
}
