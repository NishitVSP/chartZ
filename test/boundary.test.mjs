import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.ts')) files.push(p);
  }
};
walk('src');

test('src has files', () => assert.ok(files.length > 5));

test('only relative imports, with the .ts extension', () => {
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
      assert.match(m[1], /^\.{1,2}\/.*\.ts$/, `${f}: bad import ${m[1]}`);
    }
    assert.doesNotMatch(text, /\brequire\(|import\(/, `${f}: dynamic import`);
  }
});

test('no forbidden syntax', () => {
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /^\s*(export\s+)?(const\s+)?enum\s/m, `${f}: enum`);
    assert.doesNotMatch(text, /^\s*(export\s+)?(declare\s+)?namespace\s/m, `${f}: namespace`);
    assert.doesNotMatch(text, /constructor\s*\([^)]*\b(private|public|protected|readonly)\s/, `${f}: parameter property`);
  }
});

test('no any, no local Date getters, no console outside warn.ts', () => {
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /:\s*any\b|<any>|\bas any\b/, `${f}: any`);
    assert.doesNotMatch(
      text,
      /\.get(Hours|Minutes|Seconds|Date|Day|Month|FullYear|Milliseconds|TimezoneOffset)\(/,
      `${f}: local Date getter`,
    );
    if (!f.endsWith('warn.ts')) assert.doesNotMatch(text, /\bconsole\./, `${f}: console`);
  }
});

test('modules stay small', () => {
  for (const f of files) {
    const lines = readFileSync(f, 'utf8').split('\n').length;
    assert.ok(lines <= 260, `${f} has ${lines} lines`);
  }
});
