import { useId, useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

export type BarangayOption = { barangayId: string; code?: string; name: string; eligible: boolean };

export function BarangaySelection({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: BarangayOption[];
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState('');
  const id = useId();
  const selected = value ?? options.map((option) => option.barangayId);
  const query = search.trim().toLocaleLowerCase();
  const visible = options.filter((option) =>
    `${option.name} ${option.code ?? ''}`.toLocaleLowerCase().includes(query)
  );

  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 rounded-xl border border-[var(--border)] bg-white p-4 space-y-3"
      aria-describedby={id}
    >
      <legend className="sr-only">Barangay selection</legend>
      <div className="text-sm font-semibold text-[var(--foreground)]">Barangays</div>
      <label className="grid gap-1.5 text-xs font-medium text-[var(--muted-foreground)]">
        <span>Search</span>
        <Input
          type="search"
          aria-label="Search barangays"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Find a barangay"
          className="min-h-[40px] rounded-lg border-[var(--input)] bg-white text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[36px] rounded-lg border-[var(--border)] bg-[var(--muted)] text-[var(--foreground)] hover:bg-[#e5e3ec]"
          onClick={() => onChange(null)}
        >
          Select All
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[36px] rounded-lg border-[var(--border)] bg-[var(--muted)] text-[var(--foreground)] hover:bg-[#e5e3ec]"
          onClick={() => onChange([])}
        >
          Clear Selection
        </Button>
      </div>
      <p id={id} className="sr-only">
        Search only narrows this list. Select All includes every available authorized barangay. Changing source or period resets to All.
      </p>
      <p role="status" className="text-xs text-[var(--muted-foreground)]">
        {value === null
          ? 'All authorized barangays'
          : value.length === 0
            ? 'No barangays selected'
            : value.length === 1
              ? 'Single-barangay view'
              : 'Multi-barangay view'}{' '}
        · {selected.length} selected
      </p>
      <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
        {visible.map((option) => (
          <label
            key={option.barangayId}
            className="flex min-h-[40px] items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--muted)] focus-within:ring-2 focus-within:ring-[var(--primary)] cursor-pointer"
          >
            <input
              type="checkbox"
              className="h-4 w-4 shrink-0 accent-[var(--primary)]"
              checked={selected.includes(option.barangayId)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, option.barangayId]
                    : selected.filter((item) => item !== option.barangayId)
                )
              }
            />
            <span className="min-w-0 break-words text-[var(--foreground)]">
              {option.name}
              {option.code ? ` (${option.code})` : ''}
              {!option.eligible && ' (reference inactive)'}
            </span>
          </label>
        ))}
        {visible.length === 0 && (
          <p className="text-xs text-[var(--muted-foreground)] py-2">
            {options.length
              ? 'No barangays match your search.'
              : 'No barangay roster in your scope.'}
          </p>
        )}
      </div>
    </fieldset>
  );
}
