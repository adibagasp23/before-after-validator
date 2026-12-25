import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

// Combobox shadcn/ui: Popover + Command. Bisa dicari (filter label/nilai/
// catatan), navigasi keyboard ↑/↓ + Enter + Esc dari cmdk, tanda centang di
// pilihan aktif, jumlah hasil, dan highlight teks yang cocok.
// options: [{ value, label, note?, icon? (komponen lucide) }]

function Highlight({ text, query }) {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[2px] bg-amber-200 px-0.5 text-zinc-900">
        {text.slice(i, i + q.length)}
      </mark>
      {text.slice(i + q.length)}
    </>
  );
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Pilih…',
  searchPlaceholder = 'Cari…',
  emptyText = 'Tidak ditemukan.',
  groupLabel,
  mono = false,
  className,
  contentClassName,
  ariaLabel,
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const selected = options.find((o) => o.value === value);

  // Pencarian multi-kata: semua kata harus ada di label + nilai + catatan.
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = tokens.length
    ? options.filter((o) => {
        const hay = `${o.label} ${o.value} ${o.note || ''}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
    : options;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel || placeholder}
          className={cn(
            'w-full justify-between border border-zinc-300 bg-white font-normal text-zinc-900 hover:bg-zinc-50',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected?.icon &&
              React.createElement(selected.icon, {
                className: 'h-4 w-4 shrink-0 text-zinc-500',
                'aria-hidden': true,
              })}
            <span className={cn('truncate', mono && 'font-mono text-[13px]', !selected && 'text-zinc-400')}>
              {selected ? selected.label : placeholder}
            </span>
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn('w-[--radix-popover-trigger-width] min-w-64 p-0', contentClassName)}
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder}
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup
              heading={
                groupLabel ? (
                  <span className="flex items-center justify-between">
                    <span>{groupLabel}</span>
                    <span className="text-zinc-400">
                      {filtered.length} dari {options.length}
                    </span>
                  </span>
                ) : undefined
              }
            >
              {filtered.map((o) => (
                <CommandItem
                  key={o.value}
                  value={o.value}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  {o.icon &&
                    React.createElement(o.icon, {
                      className: 'h-4 w-4 shrink-0 text-zinc-500',
                      'aria-hidden': true,
                    })}
                  <span className="min-w-0 flex-1">
                    <span className={cn('block truncate', mono && 'font-mono text-[13px]')}>
                      <Highlight text={o.label} query={query} />
                    </span>
                    {o.note && (
                      <span className="block truncate text-xs text-zinc-500">
                        <Highlight text={o.note} query={query} />
                      </span>
                    )}
                  </span>
                  <Check
                    className={cn(
                      'ml-auto h-4 w-4 shrink-0',
                      o.value === value ? 'opacity-100' : 'opacity-0',
                    )}
                    aria-hidden
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <div className="flex items-center justify-between border-t border-zinc-100 px-3 py-1.5 text-[11px] text-zinc-400">
            <span>
              {filtered.length} dari {options.length} pilihan
            </span>
            <span>↑ ↓ navigasi · Enter pilih · Esc tutup</span>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
