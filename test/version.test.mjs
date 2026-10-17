import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../src/index.ts';

test('VERSION equals zuttora-charts@ + package.json version', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(VERSION, `zuttora-charts@${pkg.version}`);
});
