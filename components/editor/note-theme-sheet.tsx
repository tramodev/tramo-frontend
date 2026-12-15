'use client';

import { useRef, useState } from 'react';
import { Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import {
  DEFAULT_NOTE_PALETTE,
  NOTE_THEME_COLORS,
  NOTE_THEME_PRESETS,
  NOTE_THEME_RANGES,
  noteThemeProps,
  parseNoteTheme,
  resolveNoteTheme,
  type NoteFont,
  type NoteTheme,
  type NoteThemeColor,
  type NoteThemePreset,
  type NoteThemeRange,
} from '@/app/editor/note-theme';

const COLOR_LABELS: Record<NoteThemeColor, string> = { background: 'Background', foreground: 'Text', accent: 'Accent' };
const RANGE_LABELS: Record<NoteThemeRange, { label: string; format: (value: number) => string }> = {
  size: { label: 'Text size', format: value => `${value}px` },
  lineHeight: { label: 'Line height', format: value => value.toFixed(1) },
  width: { label: 'Width', format: value => `${value} ch` },
};
const FONT_OPTIONS = [
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
] as const satisfies readonly { value: NoteFont; label: string }[];

function PresetButton({ label, theme, selected, onSelect }: { label: string; theme: NoteTheme; selected: boolean; onSelect: () => void }) {
  const { className, style } = noteThemeProps(theme);
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={cn('flex flex-col gap-1.5 rounded-lg border p-1.5 text-left text-xs transition-colors', selected ? 'border-primary' : 'border-border hover:bg-muted')}>
      <span className={cn('flex h-12 items-center justify-center rounded-md border border-border bg-background text-base text-foreground', className)}
        style={{ ...style, fontFamily: 'var(--note-font, inherit)' }}>
        Aa<span className="ml-1 text-primary">•</span>
      </span>
      {label}
    </button>
  );
}

export function NoteThemeSheet({ noteTheme, onPreview, onSave }: {
  noteTheme: string | null;
  onPreview: (theme: string | null) => void;
  onSave: (theme: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef(noteTheme);
  const theme = parseNoteTheme(noteTheme);
  const resolved = resolveNoteTheme(theme);
  const update = (next: NoteTheme) => onPreview(JSON.stringify(next));
  const ranges = { size: theme.size, lineHeight: theme.lineHeight, width: theme.width };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      saved.current = noteTheme;
      setError('');
      return;
    }
    if (noteTheme === saved.current) return;
    const previous = saved.current;
    onSave(noteTheme ?? '{}').catch(() => {
      onPreview(previous);
      setError('Could not save the note theme.');
    });
  };

  const setColor = (color: NoteThemeColor, value: string) => update({
    ...theme,
    ...Object.fromEntries(NOTE_THEME_COLORS.map(key => [key, resolved[key] ?? DEFAULT_NOTE_PALETTE[key]])),
    [color]: value,
  });

  return (
    <>
      {error && <span role="alert" className="max-w-48 text-xs text-destructive">{error}</span>}
      <Button variant="ghost" size="icon" title="Note theme" aria-label="Note theme" onClick={() => onOpenChange(true)}>
        <Palette className="h-[15px] w-[15px]" />
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
        <SheetContent side="right" className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Note theme</SheetTitle>
            <SheetDescription>Applies to every note in this project, and to readers once you publish again.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-6 px-4 pb-6">
            <section aria-label="Presets" className="grid grid-cols-2 gap-2">
              <PresetButton label="Default" theme={{}} selected={!theme.preset && !resolved.background} onSelect={() => update(ranges)} />
              {(Object.keys(NOTE_THEME_PRESETS) as NoteThemePreset[]).map(preset => (
                <PresetButton key={preset} label={NOTE_THEME_PRESETS[preset].label} theme={{ preset }}
                  selected={theme.preset === preset && !NOTE_THEME_COLORS.some(color => theme[color])}
                  onSelect={() => update({ ...ranges, preset })} />
              ))}
            </section>
            <section aria-label="Colors" className="grid grid-cols-3 gap-2">
              {NOTE_THEME_COLORS.map(color => (
                <label key={color} className="flex flex-col items-start gap-1.5 text-xs text-muted-foreground">
                  {COLOR_LABELS[color]}
                  <input type="color" value={resolved[color] ?? DEFAULT_NOTE_PALETTE[color]} onChange={event => setColor(color, event.target.value)}
                    className="h-9 w-full cursor-pointer appearance-none overflow-hidden rounded-md border-0 bg-transparent p-0 ring-1 ring-border [&::-moz-color-swatch]:rounded-md [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0" />
                </label>
              ))}
            </section>
            <section aria-label="Font" className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Font
              <div className="grid grid-cols-3 overflow-hidden rounded-full border border-input">
                {FONT_OPTIONS.map((option, index) => (
                  <button key={option.value} type="button" aria-pressed={(resolved.font ?? 'sans') === option.value} onClick={() => update({ ...theme, font: option.value })}
                    className={cn('h-10 text-sm font-medium text-foreground transition-colors', index > 0 && 'border-l border-input',
                      (resolved.font ?? 'sans') === option.value ? 'bg-secondary text-secondary-foreground' : 'hover:bg-muted')}>
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
            {(Object.keys(NOTE_THEME_RANGES) as NoteThemeRange[]).map(key => {
              const { min, max, step, fallback } = NOTE_THEME_RANGES[key];
              const value = theme[key] ?? fallback;
              return (
                <label key={key} className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                  <span className="flex justify-between">{RANGE_LABELS[key].label}<span className="text-foreground">{RANGE_LABELS[key].format(value)}</span></span>
                  <input type="range" min={min} max={max} step={step} value={value}
                    onChange={event => update({ ...theme, [key]: Number(event.target.value) })} className="w-full accent-primary" />
                </label>
              );
            })}
            <Button variant="outline" onClick={() => update({})}>Reset to default</Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
