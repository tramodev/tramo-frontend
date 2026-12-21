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
    react: { useId: () => 'arrow', useRef: value => ({ current: value }), useState: value => [value === null ? { width: 220, height: 112 } : value, () => {}], useCallback: fn => fn, useEffect() {} },
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    '@/app/editor/graph-colors': load('app/editor/graph-colors.ts'),
    '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
  })[name] ?? {}, JSON, Math, Map, Set });
  return exports;
};

function render(props) {
  const { MapPreview } = load('components/editor/map-preview.tsx');
  const items = Object.fromEntries(['a', 'b', 'c', 'd'].map(id => [id, { id, title: `Title ${id}`, content: 'secret text' }]));
  const trails = [{ id: 't1', itemIds: ['a', 'b'] }, { id: 't2', itemIds: ['b', 'c', 'missing'] }];
  return { items, nodes: flatten(MapPreview({ trails, items, references: {}, onSelectItem() {}, ...props })) };
}

test('draws trails as lanes of empty cards without note text', () => {
  const selected = [];
  const { nodes } = render({ selectedItemId: 'b', activeTrailId: 't2', graphColors: '{"items":{"c":"red"}}', onSelectItem: item => selected.push(item.id) });
  const lanes = nodes.filter(node => node.type === 'rect' && node.props.className?.includes('fill-muted/20'));
  const cards = nodes.filter(node => node.props.role === 'button');
  const outline = card => flatten(card.props.children).find(node => node.type === 'rect');
  expect(lanes).toHaveLength(3);
  expect(cards.map(card => card.props['aria-label'])).toEqual(['Open note: Title a', 'Open note: Title b', 'Open note: Title b', 'Open note: Title c', 'Open note: Title d']);
  expect(JSON.stringify(nodes)).not.toContain('secret text');
  expect(outline(cards[1]).props.className).toContain('stroke-[var(--ed-purple)]');
  expect(cards[2].props['aria-current']).toBe(true);
  expect(cards[1].props['aria-current']).toBeUndefined();
  expect(outline(cards[3]).props.style.fill).toContain('--ed-red');
  cards[4].props.onClick();
  let prevented = false;
  cards[0].props.onKeyDown({ key: 'Enter', preventDefault: () => { prevented = true; } });
  expect(prevented).toBe(true);
  expect(selected).toEqual(['d', 'a']);
});

test('draws one arrow per mention and dashed links between shared copies', () => {
  const { nodes } = render({ references: { a: ['c', 'a'], c: ['a'], d: ['missing'] } });
  const arrows = nodes.filter(node => node.type === 'path' && node.props.markerEnd);
  const shared = nodes.filter(node => node.type === 'path' && node.props.strokeDasharray);
  expect(arrows).toHaveLength(1);
  expect(arrows[0].props.markerEnd).toBe('url(#arrow)');
  expect(shared).toHaveLength(1);
  expect(shared[0].props.stroke).toBe('var(--ed-purple)');
});

test('without a select handler the cards are not interactive', () => {
  const { nodes } = render({ onSelectItem: undefined, selectedItemId: 'a' });
  expect(nodes.some(node => node.props.role === 'button' || node.props.tabIndex !== undefined)).toBe(false);
  expect(nodes[0].props.className).toContain('pointer-events-none');
  expect(nodes.some(node => node.props.className?.includes('hover:'))).toBe(false);
});

test('dragging pans the map like a plane and does not open the note under the pointer', () => {
  const trails = ['t1', 't2', 't3', 't4', 't5'].map(id => ({ id, itemIds: ['a', 'b', 'c'] }));
  const { nodes } = render({ trails });
  const plane = nodes[0];
  const target = { scrollLeft: 0, scrollTop: 0, setPointerCapture() {} };
  expect(plane.props.className).toContain('cursor-grab');
  expect(plane.props.className).toContain('[scrollbar-width:none]');
  expect(plane.props.style.maskImage).toMatch(/^linear-gradient\(to right, transparent.*linear-gradient\(var\(--foreground\), var\(--foreground\)\)$/);
  expect(render({}).nodes[0].props.style.maskImage).toBeUndefined();
  plane.props.onPointerDown({ pointerType: 'mouse', button: 0, clientX: 100, clientY: 50, currentTarget: target });
  plane.props.onPointerMove({ clientX: 98, clientY: 50, currentTarget: target, pointerId: 1 });
  expect(target.scrollLeft).toBe(0);
  plane.props.onPointerMove({ clientX: 60, clientY: 40, currentTarget: target, pointerId: 1 });
  expect([target.scrollLeft, target.scrollTop]).toEqual([40, 10]);
  plane.props.onPointerUp();
  let stopped = false;
  plane.props.onClickCapture({ stopPropagation: () => { stopped = true; } });
  expect(stopped).toBe(true);
  stopped = false;
  plane.props.onPointerDown({ pointerType: 'mouse', button: 0, clientX: 100, clientY: 50, currentTarget: target });
  plane.props.onPointerUp();
  plane.props.onClickCapture({ stopPropagation: () => { stopped = true; } });
  expect(stopped).toBe(false);
});
