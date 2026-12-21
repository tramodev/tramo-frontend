import { expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : node?.props ? [node, ...flatten(node.props.children)] : [];
const load = path => {
  const exports = {};
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require: name => ({
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    '@/app/editor/graph-colors': load('app/editor/graph-colors.ts'),
    '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
  })[name] ?? {}, JSON });
  return exports;
};

test('draws trails as lanes of empty cards without note text', () => {
  const { MapPreview } = load('components/editor/map-preview.tsx');
  const items = Object.fromEntries(['a', 'b', 'c', 'd'].map(id => [id, { id, title: `Title ${id}`, content: 'secret text' }]));
  const trails = [{ id: 't1', itemIds: ['a', 'b'] }, { id: 't2', itemIds: ['b', 'c', 'missing'] }];
  const selected = [];
  const nodes = flatten(MapPreview({ trails, items, selectedItemId: 'b', activeTrailId: 't2', graphColors: '{"items":{"c":"red"}}', onSelectItem: item => selected.push(item.id) }));
  const lanes = nodes.filter(node => node.type === 'div' && node.props.className?.includes('min-w-10'));
  const cards = nodes.filter(node => node.type === 'button');
  expect(lanes).toHaveLength(3);
  expect(cards.map(card => card.props['aria-label'])).toEqual(['Open note: Title a', 'Open note: Title b', 'Open note: Title b', 'Open note: Title c', 'Open note: Title d']);
  expect(JSON.stringify(nodes)).not.toContain('secret text');
  expect(cards[1].props.className).toContain('border-[var(--ed-purple)]');
  expect(cards[2].props['aria-current']).toBe(true);
  expect(cards[1].props['aria-current']).toBeUndefined();
  expect(cards[3].props.style.background).toContain('--ed-red');
  cards[4].props.onClick();
  expect(selected).toEqual(['d']);
});
