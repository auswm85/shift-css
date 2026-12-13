/**
 * What the CSS in src/ defines, read with the parser the API generator uses.
 */

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_VALUES, SINGLE_TOKEN_ATTRIBUTES } from '../../scripts/api.config.ts';
import {
	type AttributeValues,
	allValues,
	type CssApi,
	parseCssSources,
} from '../../scripts/css-api.ts';
import { read, rel, SRC, walk } from './files.ts';

export {
	ATTRIBUTE_SELECTOR,
	type AttributeValues,
	allValues,
	type CssApi,
	parseCssSources,
	unescapeAttribute,
	type VarUse,
} from '../../scripts/css-api.ts';

export function parseCss(files: string[]): CssApi {
	return parseCssSources(files.map((file) => ({ file: rel(file), source: read(file) })));
}

export const srcCss = walk(SRC).filter((file) => file.endsWith('.css'));
export const api = parseCss(srcCss);

const cssFilesIn = (dir: string) =>
	readdirSync(join(SRC, dir))
		.filter((file) => file.endsWith('.css'))
		.map((file) => file.slice(0, -'.css'.length))
		.sort();
export const components = cssFilesIn('components');
export const utils = cssFilesIn('utils');
/** Folders inside components/ or utils/: build.ts doesn't build them */
export const nestedFolders = ['components', 'utils'].flatMap((dir) =>
	readdirSync(join(SRC, dir))
		.filter((name) => statSync(join(SRC, dir, name)).isDirectory())
		.map((name) => `src/${dir}/${name}/`)
);

export const componentCss = (name: string) => join(SRC, 'components', `${name}.css`);
/** CSS that applies to any element: utilities, the reset and tokens (everything but components) */
export const sharedCss = srcCss.filter(
	(file) => !components.some((name) => file === componentCss(name))
);

/** Is `value` something the CSS styles for `attribute`? */
export function valueProblem(
	attribute: string,
	value: string,
	values: AttributeValues
): string | null {
	if (allValues(values).size === 0) {
		return `${attribute}="${value}" has no matching CSS (${attribute} takes no value)`;
	}
	if (values.exact.has(value) || (DEFAULT_VALUES[attribute] ?? []).includes(value)) return null;
	const tokens = value.trim().split(/\s+/);
	if (tokens.length > 1 && SINGLE_TOKEN_ATTRIBUTES.includes(attribute)) {
		return `${attribute}="${value}" takes a single value`;
	}
	if (values.tokens.size > 0 && tokens.every((token) => values.tokens.has(token))) return null;
	if (tokens.length > 1 && values.exact.size > 0) {
		return `${attribute}="${value}" has no matching CSS (exact-match values can't be combined)`;
	}
	return `${attribute}="${value}" has no matching CSS`;
}

/**
 * Does the CSS for this value need a particular element (dialog[s-modal])? `tag` is the
 * element's name; a capitalised name (a component or <Element>) can't be checked.
 */
export function elementProblem(
	attribute: string,
	value: string,
	tag: string,
	values: AttributeValues
): string | null {
	const keys = value === '' ? [''] : [...new Set([value, ...value.trim().split(/\s+/)])];
	const required = new Set<string>();
	for (const key of keys) {
		const elements = values.elements.get(key);
		if (!elements) continue;
		if (elements.has('*')) return null;
		for (const element of elements) required.add(element);
	}
	// A value with no selector of its own falls back to the bare [s-x] rules
	if (required.size === 0) {
		const bare = values.elements.get('');
		if (!bare || bare.has('*')) return null;
		for (const element of bare) required.add(element);
	}
	if (required.has(tag)) return null;
	const list = [...required].join(', ');
	const shown = value === '' ? attribute : `${attribute}="${value}"`;
	if (/^[A-Z]|^component$/.test(tag)) {
		return `${shown} only works on <${list}>, and <${tag}> can't be checked; use <${list}>`;
	}
	return `${shown} only works on <${list}>, not <${tag}>`;
}
