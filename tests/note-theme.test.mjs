import { expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const exports = {};
runInNewContext(ts.transpileModule(readFileSync('app/editor/note-theme.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, JSON, Math, Number, Object, String });
const { contrastRatio, noteThemeProps, parseNoteTheme } = exports;
const plain = value => JSON.parse(JSON.stringify(value));

test.each([
  [null],
  ['not json'],
  ['[]'],
  ['"paper"'],
  ['{"preset":"__proto__"}'],
  ['{"preset":"toString"}'],
])('falls back to the default theme for %s', input => {
  expect(plain(parseNoteTheme(input))).toEqual({});
  expect(plain(noteThemeProps(input))).toEqual({ className: '', style: {} });
});

test('drops values that could escape a CSS custom property', () => {
  const theme = parseNoteTheme(JSON.stringify({
    background: 'url(https://evil.example/x)',
    foreground: 'red; position: fixed',
    accent: '#12345g',
    font: 'Comic Sans',
    size: '99',
    width: Infinity,
  }));
  expect(plain(theme)).toEqual({});
});

test('keeps valid values and clamps ranges', () => {
  expect(plain(parseNoteTheme('{"preset":"nord","background":"#ABCDEF","font":"mono","size":40,"lineHeight":0,"width":80}')))
    .toEqual({ preset: 'nord', font: 'mono', background: '#abcdef', size: 22, lineHeight: 1.2, width: 80 });
});

test('maps a preset with overrides to scoped CSS variables', () => {
  expect(plain(noteThemeProps('{"preset":"paper","accent":"#ff0000","size":16,"width":60}'))).toEqual({
    className: 'note-theme',
    style: {
      '--background': '#fbf8f1',
      '--foreground': '#2b2722',
      '--primary': '#ff0000',
      '--note-link': '#ff0000',
      '--note-font': 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
      '--note-font-size': '1rem',
      '--editor-content-max-width': 'calc(60ch + 28px)',
      colorScheme: 'light',
    },
  });
});

test('typography without colors keeps the app palette', () => {
  expect(plain(noteThemeProps('{"lineHeight":1.8}'))).toEqual({ className: '', style: { '--note-line-height': '1.8' } });
});

test.each([
  ['{"preset":"nord"}', 'dark'],
  ['{"preset":"sepia"}', 'light'],
  ['{"background":"#1a1a1a"}', 'dark'],
  ['{"background":"#cccccc"}', 'light'],
])('derives the color scheme from the background of %s', (input, scheme) => {
  expect(noteThemeProps(input).style.colorScheme).toBe(scheme);
});

test('keeps a sanitized custom palette next to the active preset', () => {
  expect(plain(parseNoteTheme(JSON.stringify({
    preset: 'paper',
    custom: { preset: 'nord', accent: '#ABCDEF', background: 'red', size: 20, custom: { accent: '#000000' } },
  })))).toEqual({ preset: 'paper', custom: { preset: 'nord', accent: '#abcdef' } });
  expect(plain(parseNoteTheme('{"custom":{"preset":"nord"}}'))).toEqual({});
  expect(plain(noteThemeProps('{"custom":{"accent":"#abcdef"}}'))).toEqual({ className: '', style: {} });
});

test('a single custom color leaves the rest to the app palette', () => {
  expect(plain(noteThemeProps('{"accent":"#abcdef"}'))).toEqual({
    className: 'note-theme',
    style: { '--primary': '#abcdef', '--note-link': '#abcdef' },
  });
});

test('measures contrast like WCAG', () => {
  expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
  expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21);
  expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});
