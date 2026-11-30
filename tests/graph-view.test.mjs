import { expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, modules, suffix = '') {
  const exports = {};
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8') + suffix, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, Error, Math, Number, require: name => modules[name] ?? (name.startsWith('@/') ? {} : require(name)) });
  return exports;
}
const graph = load('app/editor/graph-function.ts', { katex: { default: require('katex') } });
const states = [];
let index = 0;
const react = {
  useState: initial => { const i = index++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; },
  useRef: value => ({ current: value }),
  useMemo: fn => fn(),
  useEffect() {},
  useLayoutEffect() {},
  useCallback: fn => fn,
};
const { GraphView } = load('app/editor/plugins/GraphComponent.tsx', { react, '@/app/editor/graph-function': graph }, '\nexports.GraphView = GraphView;');
const render = props => { index = 0; return GraphView(props); };
const all = (element, type) => !element || typeof element !== 'object' ? []
  : [...(element.type === type ? [element] : []), ...[element.props?.children].flat().flatMap(child => all(child, type))];
const range = tree => all(tree, 'svg')[0].props['aria-label'];
const button = (tree, name) => all(tree, 'button').find(b => b.props['aria-label'] === name || b.props.children === name);

test('zoom buttons change the plotted x range without unmounting the plot', () => {
  let tree = render({ equation: 'x^2', zoomable: true });
  expect(range(tree)).toBe('Graph of x^2 for x from -10 to 10');
  expect(button(tree, 'Reset').props.disabled).toBe(true);
  button(tree, 'Zoom in').props.onClick();
  tree = render({ equation: 'x^2', zoomable: true });
  expect(range(tree)).toBe('Graph of x^2 for x from -5 to 5');
  button(tree, 'Zoom out').props.onClick();
  tree = render({ equation: 'x^2', zoomable: true });
  button(tree, 'Zoom out').props.onClick();
  tree = render({ equation: 'x^2', zoomable: true });
  expect(range(tree)).toBe('Graph of x^2 for x from -20 to 20');
  button(tree, 'Reset').props.onClick();
  expect(range(render({ equation: 'x^2', zoomable: true }))).toBe('Graph of x^2 for x from -10 to 10');
});

test('a range without real values keeps the same plot box', () => {
  states.length = 0;
  const tree = render({ equation: '\\sqrt{-x-20}', zoomable: true });
  expect(all(tree, 'svg')).toHaveLength(1);
  expect(all(tree, 'polyline')).toHaveLength(0);
});

test('the editing preview has no zoom controls', () => {
  states.length = 0;
  expect(all(render({ equation: 'x' }), 'button')).toHaveLength(0);
});
