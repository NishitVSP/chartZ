// Fails when the built JavaScript is over the budget: gzip of all dist/*.js joined, as a bundler would ship it.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGET_BYTES = 30 * 1024;
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) files.push(p);
  }
};
walk('dist');

const total = gzipSync(Buffer.concat(files.map((f) => readFileSync(f)))).length;
const kb = (total / 1024).toFixed(2);
console.log(`dist: ${files.length} files, ${kb} KB gzip (budget 30 KB)`);
if (total > BUDGET_BYTES) {
  console.error('Over the size budget.');
  process.exit(1);
}
