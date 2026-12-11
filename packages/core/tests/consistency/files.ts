/**
 * Paths and file reading for the consistency tests. Every file read goes through `read`, so
 * the last test can check that CI runs the suite whenever one of them changes.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blank, skipString } from '../../scripts/text.ts';

export { blank, lineAt, skipBraces, skipString, stripComments } from '../../scripts/text.ts';

export const CORE = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const REPO = join(CORE, '../..');
export const SRC = join(CORE, 'src');
export const DOCS = join(REPO, 'apps/docs/src');

export const filesRead = new Set<string>();

export function read(path: string): string {
	filesRead.add(path);
	return readFileSync(path, 'utf8');
}

/** Repo-relative path with forward slashes, for messages and comparisons. */
export const rel = (path: string) => relative(REPO, path).split(sep).join('/');

/** Files under `dir`, skipping dotfiles (.DS_Store) and node_modules. */
export const walk = (dir: string): string[] =>
	readdirSync(dir)
		.filter((name) => !name.startsWith('.') && name !== 'node_modules')
		.flatMap((name) => {
			const path = join(dir, name);
			return statSync(path).isDirectory() ? walk(path) : [path];
		});

/** existsSync, but case-sensitive on every platform (macOS and Windows are not). */
export function existsExact(path: string): boolean {
	let dir = REPO;
	for (const part of relative(REPO, path).split(sep)) {
		if (!existsSync(dir) || !readdirSync(dir).includes(part)) return false;
		dir = join(dir, part);
	}
	return true;
}

/**
 * TypeScript/JavaScript without comments (offsets kept). Strings, including `//` in URLs, are
 * left alone.
 */
export function stripTsComments(code: string): string {
	let out = '';
	for (let i = 0; i < code.length; i++) {
		const char = code[i] as string;
		if (char === '"' || char === "'" || char === '`') {
			// A stray apostrophe in JSX text (Don't) must not swallow the rest of the file
			const end = skipString(code, i, true);
			out += code.slice(i, end);
			i = end - 1;
		} else if (code.startsWith('/*', i)) {
			const end = code.indexOf('*/', i + 2);
			const stop = end < 0 ? code.length : end + 2;
			out += blank(code.slice(i, stop));
			i = stop - 1;
		} else if (code.startsWith('//', i)) {
			const end = code.indexOf('\n', i);
			const stop = end < 0 ? code.length : end;
			out += blank(code.slice(i, stop));
			i = stop - 1;
		} else {
			out += char;
		}
	}
	return out;
}
