import type { CSSProperties } from 'react';

export const NOTE_FONTS = ['sans', 'serif', 'mono'] as const;
export const NOTE_THEME_COLORS = ['background', 'foreground', 'accent'] as const;
export const NOTE_THEME_RANGES = {
  size: { min: 13, max: 22, step: 1, fallback: 15 },
  lineHeight: { min: 1.2, max: 2.2, step: 0.1, fallback: 1.6 },
  width: { min: 50, max: 110, step: 2, fallback: 72 },
} as const;

export type NoteFont = typeof NOTE_FONTS[number];
export type NoteThemeColor = typeof NOTE_THEME_COLORS[number];
export type NoteThemeRange = keyof typeof NOTE_THEME_RANGES;
export type Palette = Record<NoteThemeColor, string>;

export const DEFAULT_NOTE_PALETTE: Palette = { background: '#ffffff', foreground: '#111111', accent: '#1a1a1a' };
export const NOTE_THEME_PRESETS = {
  paper: { label: 'Paper', background: '#fbf8f1', foreground: '#2b2722', accent: '#8a4b2a', font: 'serif' },
  sepia: { label: 'Sepia', background: '#f1e7d0', foreground: '#433422', accent: '#9c5b25' },
  'solarized-light': { label: 'Solarized Light', background: '#fdf6e3', foreground: '#586e75', accent: '#268bd2' },
  'github-light': { label: 'GitHub Light', background: '#ffffff', foreground: '#1f2328', accent: '#0969da' },
  'solarized-dark': { label: 'Solarized Dark', background: '#002b36', foreground: '#93a1a1', accent: '#2aa198' },
  nord: { label: 'Nord', background: '#2e3440', foreground: '#d8dee9', accent: '#88c0d0' },
  dracula: { label: 'Dracula', background: '#282a36', foreground: '#f8f8f2', accent: '#bd93f9' },
  terminal: { label: 'Terminal', background: '#0c0c0c', foreground: '#33ff66', accent: '#ffcc00', font: 'mono' },
} as const satisfies Record<string, Palette & { label: string; font?: NoteFont }>;

export type NoteThemePreset = keyof typeof NOTE_THEME_PRESETS;
export type NoteThemeColors = { preset?: NoteThemePreset } & Partial<Record<NoteThemeColor, string>>;
export type NoteTheme = NoteThemeColors & { font?: NoteFont; custom?: NoteThemeColors } & Partial<Record<NoteThemeRange, number>>;

const HEX = /^#[0-9a-f]{6}$/i;
const FONT_FAMILIES: Record<NoteFont, string> = {
  sans: 'var(--font-roboto)',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  mono: 'var(--font-roboto-mono)',
};
export const COLOR_VARIABLES: Record<NoteThemeColor, string> = { background: '--background', foreground: '--foreground', accent: '--primary' };

export const NOTE_THEME_STORAGE_KEY = 'tramo:noteTheme';

export function readCachedNoteTheme(): string | null {
  try { return localStorage.getItem(NOTE_THEME_STORAGE_KEY); } catch { return null; }
}

export function cacheNoteTheme(value: string | null) {
  try {
    if (value) localStorage.setItem(NOTE_THEME_STORAGE_KEY, value);
    else localStorage.removeItem(NOTE_THEME_STORAGE_KEY);
  } catch {}
}

export function noteThemeColors(theme: NoteTheme): NoteThemeColors | undefined {
  if (!NOTE_THEME_COLORS.some(color => theme[color])) return undefined;
  return { preset: theme.preset, background: theme.background, foreground: theme.foreground, accent: theme.accent };
}

export function parseNoteTheme(input: string | null | undefined): NoteTheme {
  let stored: unknown;
  try { stored = JSON.parse(input || '{}'); } catch { return {}; }
  return readNoteTheme(stored, true);
}

function readNoteTheme(stored: unknown, withCustom: boolean): NoteTheme {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const value = stored as Record<string, unknown>;
  const theme: NoteTheme = {};
  if (typeof value.preset === 'string' && Object.hasOwn(NOTE_THEME_PRESETS, value.preset)) theme.preset = value.preset as NoteThemePreset;
  if (NOTE_FONTS.includes(value.font as NoteFont)) theme.font = value.font as NoteFont;
  for (const color of NOTE_THEME_COLORS) {
    const hex = value[color];
    if (typeof hex === 'string' && HEX.test(hex)) theme[color] = hex.toLowerCase();
  }
  for (const key of Object.keys(NOTE_THEME_RANGES) as NoteThemeRange[]) {
    const { min, max } = NOTE_THEME_RANGES[key];
    const number = value[key];
    if (typeof number === 'number' && Number.isFinite(number)) theme[key] = Math.min(max, Math.max(min, number));
  }
  const custom = withCustom ? noteThemeColors(readNoteTheme(value.custom, false)) : undefined;
  if (custom) theme.custom = custom;
  return theme;
}

export function resolveNoteTheme(theme: NoteTheme): Partial<Palette> & { font?: NoteFont } {
  const preset: Partial<Palette> & { font?: NoteFont } = theme.preset ? NOTE_THEME_PRESETS[theme.preset] : {};
  return {
    background: theme.background ?? preset.background,
    foreground: theme.foreground ?? preset.foreground,
    accent: theme.accent ?? preset.accent,
    font: theme.font ?? preset.font,
  };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(index => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDark(hex: string): boolean {
  return luminance(hex) < 0.179;
}

export function contrastRatio(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

export function noteThemeProps(input: string | NoteTheme | null | undefined): { className: string; style: CSSProperties } {
  const theme = typeof input === 'object' && input ? input : parseNoteTheme(input);
  const resolved = resolveNoteTheme(theme);
  const style: Record<string, string> = {};
  for (const color of NOTE_THEME_COLORS) {
    const hex = resolved[color];
    if (hex) style[COLOR_VARIABLES[color]] = hex;
  }
  if (resolved.accent) style['--note-link'] = resolved.accent;
  if (resolved.font) style['--note-font'] = FONT_FAMILIES[resolved.font];
  if (theme.size) style['--note-font-size'] = `${theme.size / 16}rem`;
  if (theme.lineHeight) style['--note-line-height'] = String(theme.lineHeight);
  if (theme.width) style['--editor-content-max-width'] = `calc(${theme.width}ch + 28px)`;
  if (resolved.background) style.colorScheme = isDark(resolved.background) ? 'dark' : 'light';
  return {
    className: NOTE_THEME_COLORS.some(color => resolved[color]) ? 'note-theme' : '',
    style: style as CSSProperties,
  };
}
