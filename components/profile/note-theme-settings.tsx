// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useMounted } from "@/hooks/use-mounted"
import { setNoteThemePreference } from "@/lib/note-theme-prefs"
import {
  COLOR_VARIABLES,
  contrastRatio,
  DEFAULT_NOTE_PALETTE,
  NOTE_THEME_COLORS,
  NOTE_THEME_PRESETS,
  NOTE_THEME_RANGES,
  cacheNoteTheme,
  noteThemeColors,
  noteThemeProps,
  parseNoteTheme,
  resolveNoteTheme,
  type NoteFont,
  type Palette,
  type NoteTheme,
  type NoteThemeColor,
  type NoteThemePreset,
  type NoteThemeRange,
} from "@/app/editor/note-theme"

const SAVE_DELAY = 600

const COLOR_LABELS: Record<NoteThemeColor, string> = { background: "Background", foreground: "Text", accent: "Accent" }
const RANGE_LABELS: Record<NoteThemeRange, { label: string; format: (value: number) => string }> = {
  size: { label: "Text size", format: value => `${value}px` },
  lineHeight: { label: "Line height", format: value => value.toFixed(1) },
  width: { label: "Width", format: value => `${value} ch` },
}
const FONT_OPTIONS = [
  { value: "sans", label: "Sans" },
  { value: "serif", label: "Serif" },
  { value: "mono", label: "Mono" },
] as const satisfies readonly { value: NoteFont; label: string }[]

function PresetButton({ label, theme, selected, onSelect }: { label: string; theme: NoteTheme; selected: boolean; onSelect: () => void }) {
  const { className, style } = noteThemeProps(theme)
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={cn("flex flex-col gap-1.5 rounded-lg border p-1.5 text-left text-xs transition-colors", selected ? "border-primary" : "border-border hover:bg-muted")}>
      <span className={cn("flex h-12 items-center justify-center rounded-md border border-border bg-background text-base text-foreground", className)}
        style={{ ...style, fontFamily: "var(--note-font, inherit)" }}>
        Aa<span className="ml-1 text-primary">•</span>
      </span>
      {label}
    </button>
  )
}

function NotePreview({ theme }: { theme: NoteTheme }) {
  const { className, style } = noteThemeProps(theme)
  return (
    <div aria-hidden className={cn("overflow-hidden rounded-2xl border border-border bg-background text-foreground", className)} style={style}>
      <div className="editor-content-column">
        <div className="editor-input">
          <p className="mb-2 text-[1.5em] font-semibold leading-tight">As we may think</p>
          <p className="pr-7">
            Consider a future device in which an individual stores all their books, records and communications, and which is
            mechanized so that it may be consulted with <span className="editor-link underline">exceeding speed</span> and flexibility.
          </p>
        </div>
      </div>
    </div>
  )
}

function appPalette(): Palette {
  const style = getComputedStyle(document.documentElement)
  return Object.fromEntries(NOTE_THEME_COLORS.map(color => {
    const value = style.getPropertyValue(COLOR_VARIABLES[color]).trim().toLowerCase().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/, "#$1$1$2$2$3$3")
    return [color, /^#[0-9a-f]{6}$/.test(value) ? value : DEFAULT_NOTE_PALETTE[color]]
  })) as Palette
}

export function NoteThemeSettings({ initialTheme }: { initialTheme: string | null }) {
  const [value, setValue] = useState(initialTheme)
  const [saveError, setSaveError] = useState(false)
  const saved = useRef(initialTheme)
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; next: string } | null>(null)
  const inFlight = useRef(0)
  const theme = parseNoteTheme(value)
  const resolved = resolveNoteTheme(theme)
  const isCustom = NOTE_THEME_COLORS.some(color => theme[color])
  const custom = isCustom ? noteThemeColors(theme) : theme.custom
  const kept = { size: theme.size, lineHeight: theme.lineHeight, width: theme.width, custom }
  const base = useMounted() ? appPalette() : DEFAULT_NOTE_PALETTE
  const contrast = contrastRatio(resolved.foreground ?? base.foreground, resolved.background ?? base.background)

  const flush = () => {
    const current = pending.current
    if (!current) return
    clearTimeout(current.timer)
    pending.current = null
    inFlight.current++
    void setNoteThemePreference(current.next).catch(() => ({ error: "failed" })).then(result => {
      if (result.error) {
        if (!pending.current && inFlight.current === 1) {
          setValue(saved.current)
          cacheNoteTheme(saved.current)
        }
        setSaveError(true)
        return
      }
      saved.current = current.next
    }).finally(() => { inFlight.current-- })
  }
  const flushRef = useRef(flush)
  useEffect(() => { flushRef.current = flush })
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      flushRef.current()
      if (inFlight.current) { event.preventDefault(); event.returnValue = "" }
    }
    window.addEventListener("beforeunload", beforeUnload)
    return () => {
      window.removeEventListener("beforeunload", beforeUnload)
      flushRef.current()
    }
  }, [])

  const update = (next: NoteTheme) => {
    const serialized = JSON.stringify(next)
    setValue(serialized)
    cacheNoteTheme(serialized)
    setSaveError(false)
    if (pending.current) clearTimeout(pending.current.timer)
    pending.current = { timer: setTimeout(() => flushRef.current(), SAVE_DELAY), next: serialized }
  }

  const setColor = (color: NoteThemeColor, hex: string) => {
    const next: NoteTheme = { ...theme, [color]: hex }
    update({ ...next, custom: noteThemeColors(next) })
  }

  return (
    <>
      {saveError && (
        <div role="alert" className="text-sm text-destructive">Couldn&apos;t save that change, try again.</div>
      )}

      <section>
        <h2 className="mb-1 text-lg font-medium">Editor theme</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          How the editor looks while you write, in every project. Readers of your published projects see the default style.
        </p>
        <NotePreview theme={theme} />
      </section>

      <section>
        <h3 className="mb-3 text-sm font-medium">Start from</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <PresetButton label="Default" theme={{}} selected={!theme.preset && !isCustom} onSelect={() => update(kept)} />
          {(Object.keys(NOTE_THEME_PRESETS) as NoteThemePreset[]).map(preset => (
            <PresetButton key={preset} label={NOTE_THEME_PRESETS[preset].label} theme={{ preset }}
              selected={theme.preset === preset && !isCustom}
              onSelect={() => update({ ...kept, preset })} />
          ))}
          {custom && <PresetButton label="Custom" theme={custom} selected={isCustom} onSelect={() => update({ ...kept, ...custom })} />}
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div>
          <h3 className="mb-1 text-sm font-medium">Make it your own</h3>
          <p className="text-sm text-muted-foreground">Change any color to create your Custom theme. Spacing stays when you switch themes.</p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            {NOTE_THEME_COLORS.map(color => (
              <label key={color} className="flex flex-col items-start gap-1.5 text-xs text-muted-foreground">
                {COLOR_LABELS[color]}
                <input type="color" value={resolved[color] ?? base[color]} onChange={event => setColor(color, event.target.value)}
                  className="h-9 w-full cursor-pointer appearance-none overflow-hidden rounded-md border-0 bg-transparent p-0 ring-1 ring-border [&::-moz-color-swatch]:rounded-md [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0" />
              </label>
            ))}
          </div>
          {contrast < 4.5 && (
            <p role="status" className="text-xs text-destructive">
              Text and background are hard to tell apart ({contrast.toFixed(1)}:1). Aim for at least 4.5:1.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Font
          <div className="grid grid-cols-3 overflow-hidden rounded-full border border-input">
            {FONT_OPTIONS.map((option, index) => (
              <button key={option.value} type="button" aria-pressed={(resolved.font ?? "sans") === option.value} onClick={() => update({ ...theme, font: option.value })}
                className={cn("h-10 text-sm font-medium text-foreground transition-colors", index > 0 && "border-l border-input",
                  (resolved.font ?? "sans") === option.value ? "bg-secondary text-secondary-foreground" : "hover:bg-muted")}>
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {(Object.keys(NOTE_THEME_RANGES) as NoteThemeRange[]).map(key => {
          const { min, max, step, fallback } = NOTE_THEME_RANGES[key]
          const current = theme[key] ?? fallback
          return (
            <label key={key} className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              <span className="flex justify-between">{RANGE_LABELS[key].label}<span className="text-foreground">{RANGE_LABELS[key].format(current)}</span></span>
              <input type="range" min={min} max={max} step={step} value={current}
                onChange={event => update({ ...theme, [key]: Number(event.target.value) })} className="w-full accent-primary" />
            </label>
          )
        })}
        <div>
          <Button variant="outline" onClick={() => update({ custom })}>Reset to default</Button>
        </div>
      </section>
    </>
  )
}
