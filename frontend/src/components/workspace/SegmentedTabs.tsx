export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  className = '',
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <div
      className={`inline-flex rounded-lg bg-[var(--muted)] p-1 gap-1 ${className}`.trim()}
      role="group"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[36px] rounded-md px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              active
                ? 'bg-white text-[var(--foreground)] shadow-xs'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
