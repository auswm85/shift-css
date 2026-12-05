/**
 * Shift CSS - Bundle Size Check
 *
 * Fails when the gzipped dist/shift.min.css exceeds the budget. Run after `bun run build`.
 * Used by `bun run check` and CI.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const MAX_GZIP_BYTES = 15 * 1024;

const minified = join(dirname(fileURLToPath(import.meta.url)), '../dist/shift.min.css');

if (!existsSync(minified)) {
	console.error('✗ dist/shift.min.css not found. Run `bun run build` first.');
	process.exit(1);
}

const content = readFileSync(minified);
// Default level (6) matches `gzip -c`, which the CI check used before this script
const gzipBytes = gzipSync(content).length;
const kb = (bytes: number) => (bytes / 1024).toFixed(2);

console.log('📊 Bundle Size Report');
console.log(`Minified: ${kb(content.length)} KB`);
console.log(
	`Gzipped:  ${kb(gzipBytes)} KB (budget ${kb(MAX_GZIP_BYTES)} KB, ${kb(MAX_GZIP_BYTES - gzipBytes)} KB left)`
);

if (gzipBytes > MAX_GZIP_BYTES) {
	console.error('✗ Bundle exceeds the 15KB gzipped budget');
	process.exit(1);
}

console.log('✓ Bundle size within budget');
