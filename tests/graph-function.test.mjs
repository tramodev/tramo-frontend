import { expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const exports = {};
runInNewContext(ts.transpileModule(readFileSync('app/editor/graph-function.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, Error, Math, Number, require: name => name === 'katex' ? { default: require('katex') } : require(name) });
const { compileGraph } = exports;

const at = (source, x) => {
  const { fn, error } = compileGraph(source);
  expect(error).toBeNull();
  return fn(x);
};

test.each([
  ['x^2', 3, 9],
  ['f(x) = 2x + 1', 4, 9],
  ['y = \\frac{x}{2}', 5, 2.5],
  ['\\sqrt{x}', 9, 3],
  ['\\sqrt[3]{x}', -8, -2],
  ['\\sin^2 x + \\cos^2 x', 0.7, 1],
  ['\\sin(x)\\cos(x)', 1, Math.sin(1) * Math.cos(1)],
  ['\\log_2 x', 8, 3],
  ['\\log_x 8', 2, 3],
  ['\\log_{x+1} 9', 2, 2],
  ['\\log_x^2 8', 2, 9],
  ['\\ln x', Math.E, 1],
  ['e^{-x}', 0, 1],
  ['-x^2', 3, -9],
  ['12.5 \\cdot x', 2, 25],
  ['x/2*3', 4, 6],
  ['|x - 3|', 1, 2],
  ['\\left| x \\right|', -4, 4],
  ['2\\pi x', 1, 2 * Math.PI],
  ['\\dfrac{1}{x}', 4, 0.25],
  ['(x+1)(x-1)', 3, 8],
  ['1.5\\, x', 2, 3],
  ['f(x)= sin(x+2)', 1, Math.sin(3)],
  ['sin^2 x + cos^2 x', 0.3, 1],
  ['sinh x', 1, Math.sinh(1)],
  ['2 pi x', 1, 2 * Math.PI],
  ['pi^2', 0, Math.PI ** 2],
  ['ln(e x)', 1, 1],
  ['sqrt(x)', 4, 2],
  ['abs(x - 3)', 1, 2],
  ['y', 0, NaN],
  ['10^2', 0, 100],
  ['1.5^2', 0, 2.25],
  ['0.5^x', 1, 0.5],
  ['2^{10}x', 1, 1024],
  ['(x+1)^2', 2, 9],
  ['\\sin(x)^2', 1, Math.sin(1) ** 2],
  ['|x-1|^2', 3, 4],
  ['\\left(x+1\\right)^2', 2, 9],
  ['\\lfloor x \\rfloor', 1.5, 1],
  ['\\lfloor x \\rfloor', -1.5, -2],
  ['\\lceil x \\rceil', 1.5, 2],
  ['\\left\\lfloor x \\right\\rfloor', 2.7, 2],
  ['\\lfloor x \\rfloor^2', 2.5, 4],
])('%s at x=%d', (source, x, expected) => {
  if (Number.isNaN(expected)) expect(compileGraph(source).fn).toBeNull();
  else expect(at(source, x)).toBeCloseTo(expected, 10);
});

test.each(['y', 'x + y', '\\int x', 'x <', 'x <= 2', 'y \\geq = x', 'x_1', '', 'f(x) =', '(x', '\\frac{x'])('%s is rejected with a message', source => {
  const { fn, error } = compileGraph(source);
  expect(fn).toBeNull();
  expect(typeof error).toBe('string');
  expect(error.length).toBeGreaterThan(0);
});

test.each([
  ['10_2', 'Subscripts are not supported.'],
  ['\\lfloor x \\rceil', 'Missing closing \\rfloor.'],
  ['\\href{https://example.com}{x}', 'Cannot graph \\href.'],
  ['\\url{https://example.com}', 'Cannot graph \\url.'],
])('%s explains what cannot be graphed', (source, message) => {
  expect(compileGraph(source)).toEqual({ fn: null, error: message });
});

test('katex parse tree keeps the shape the evaluator relies on', () => {
  const katex = require('katex');
  expect(katex.__parse('\\frac{\\sin x}{2}', {})[0]).toMatchObject({ type: 'genfrac', numer: { type: 'ordgroup', body: [{ type: 'op', name: '\\sin' }, { type: 'mathord', text: 'x' }] } });
});

const { plot } = exports;
const line = (fn, domain = 10) => {
  const { segments, low, high } = plot(fn, domain);
  return { points: segments.flat(), low, high };
};

test('plot keeps fast oscillations within a few percent of the real curve', () => {
  const fn = compileGraph('\\sin(100x)').fn;
  const { points, low, high } = line(fn);
  const worst = Math.max(...points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    return Math.abs(fn((x + px) / 2) - (y + py) / 2);
  }));
  expect(worst / (high - low)).toBeLessThan(0.05);
});

test('plot shows the whole range of a bounded function', () => {
  const { points, low } = line(compileGraph('\\sqrt{x}').fn);
  expect(low).toBeLessThanOrEqual(0);
  expect(points[0]).toEqual([0, 0]);
});

test('plot still trims asymptotes', () => {
  const { high } = line(compileGraph('\\frac{1}{x}').fn);
  expect(high).toBeLessThan(10);
});

test('plot follows the requested domain', () => {
  const { points } = line(x => x, 0.5);
  expect(points[0][0]).toBe(-0.5);
  expect(points.at(-1)[0]).toBe(0.5);
});
