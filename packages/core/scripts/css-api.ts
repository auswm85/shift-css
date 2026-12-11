/**
 * What CSS defines: attributes and their values, classes, custom properties. Shared by the API
 * generator and the consistency tests.
 */

import { blank, lineAt, skipBraces, stripComments } from './text.ts';

export interface AttributeValues {
	/** Values matched as the whole attribute: [s-flex="col"] */
	exact: Set<string>;
	/** Values matched as one space-separated token: [s-hide-on~="sm"] */
	tokens: Set<string>;
	/** A [s-flex] selector exists, so the attribute does something with no value */
	bare: boolean;
	/** [s-x=""]: a rule only the bare attribute (or s-x="") matches, not s-x="true" or "default" */
	emptyOnly: boolean;
	/**
	 * Elements each selector requires, by value ('' for a bare [s-x]). '*' means any element:
	 * dialog[s-modal] gives { '' => {'dialog'} }.
	 */
	elements: Map<string, Set<string>>;
}

export interface VarUse {
	name: string;
	fallback: boolean;
	where: string;
}

export interface CssApi {
	attributes: Map<string, AttributeValues>;
	classes: Set<string>;
	/** Attributes whose value the CSS shows as text with attr(), e.g. s-tooltip */
	freeText: Set<string>;
	/** Attribute selectors these checks do not understand (e.g. ^=, *=, case flags) */
	unsupported: string[];
	/** Custom properties declared (--x: …) or registered (@property --x) */
	properties: Set<string>;
	varUses: VarUse[];
	/** Attributes (s-x, or s-x=v for a value) that some selector styles on their own */
	standalone: Set<string>;
	/** The rest: the attributes each is styled together with ([s-badge][s-pill]: s-pill → "s-badge") */
	companions: Map<string, Set<string>>;
}

export const allValues = (values: AttributeValues) => new Set([...values.exact, ...values.tokens]);
export const unescapeAttribute = (name: string) => name.replace(/\\:/g, ':');

export const ATTRIBUTE_SELECTOR =
	/^\[(s-(?:[a-z0-9-]|\\:)+)(?:(~?)=(?:"([^"]*)"|'([^']*)'|([a-z0-9-]+)))?\]$/;

/** Blank out :not(…): [x]:not([s-y="z"]) does not style s-y="z". */
function withoutNot(css: string): string {
	let out = css;
	for (let start = out.indexOf(':not('); start >= 0; start = out.indexOf(':not(', start + 1)) {
		let depth = 0;
		let end = start + 4;
		for (; end < out.length; end++) {
			if (out[end] === '(') depth++;
			else if (out[end] === ')' && --depth === 0) break;
		}
		out = out.slice(0, start) + blank(out.slice(start, end + 1)) + out.slice(end + 1);
	}
	return out;
}

/** Which attributes each compound selector styles alone, and which only with others */
function readCompounds(styling: string, api: CssApi): void {
	for (const rule of styling.matchAll(/([^{};]+)\{/g)) {
		const prelude = (rule[1] as string).trim();
		if (prelude.startsWith('@')) continue;
		let blanked = '';
		let depth = 0;
		for (const char of prelude.replace(/:(?:where|is)\(([^(),]*)\)/g, '$1')) {
			if (char === '(') depth++;
			blanked += depth > 0 ? ' ' : char;
			if (char === ')') depth--;
		}
		for (const selector of blanked.split(',')) {
			for (const compound of selector.trim().split(/\s*[>+~]\s*|\s+/)) {
				const attributes = [
					...compound.matchAll(
						/\[(s-(?:[a-z0-9-]|\\:)+)(?:~?=(?:"([^"]*)"|'([^']*)'|([a-z0-9-]+)))?\]/g
					),
				].map((match) => ({
					name: unescapeAttribute(match[1] as string),
					value: match[2] ?? match[3] ?? match[4] ?? '',
				}));
				for (const { name, value } of attributes) {
					const key = value === '' ? name : `${name}=${value}`;
					const others = [
						...new Set(attributes.filter((item) => item.name !== name).map((item) => item.name)),
					].sort();
					// &[s-size="lg"] nested in [s-btn] {…}: the parent is unknown here, so count it as alone
					if (others.length === 0 || compound.startsWith('&')) api.standalone.add(key);
					else {
						const set = api.companions.get(key) ?? new Set<string>();
						set.add(others.join(' '));
						api.companions.set(key, set);
					}
				}
			}
		}
	}
}

/** The element a compound selector ending at `index` starts with, or '*'. */
function elementBefore(css: string, index: number): string {
	let i = index;
	while (i > 0) {
		const char = css[i - 1] as string;
		if (char === ']') i = css.lastIndexOf('[', i - 1);
		else if (/[\s,(>+~{};]/.test(char)) break;
		else i--;
	}
	return css.slice(i, index).match(/^[a-z][a-z0-9]*/)?.[0] ?? '*';
}

/** `file` is only used to say where things are */
export function parseCssSources(sources: { file: string; source: string }[]): CssApi {
	const api: CssApi = {
		attributes: new Map(),
		classes: new Set(),
		freeText: new Set(),
		unsupported: [],
		properties: new Set(),
		varUses: [],
		standalone: new Set(),
		companions: new Map(),
	};
	for (const { file, source } of sources) {
		const css = stripComments(source);
		for (const match of css.matchAll(/\[s-[^\]]*\]/g)) {
			if (!ATTRIBUTE_SELECTOR.test(match[0])) {
				api.unsupported.push(`${file}:${lineAt(css, match.index)}: ${match[0]}`);
			}
		}
		const styling = withoutNot(css);
		readCompounds(styling, api);
		for (const match of styling.matchAll(/\[s-[^\]]*\]/g)) {
			const parts = match[0].match(ATTRIBUTE_SELECTOR);
			if (!parts) continue; // reported above
			const name = unescapeAttribute(parts[1] as string);
			const values = api.attributes.get(name) ?? {
				exact: new Set<string>(),
				tokens: new Set<string>(),
				bare: false,
				emptyOnly: false,
				elements: new Map<string, Set<string>>(),
			};
			const value = parts[3] ?? parts[4] ?? parts[5] ?? '';
			if (parts[3] === '' || parts[4] === '') values.emptyOnly = true;
			if (value === '') values.bare = true;
			else (parts[2] ? values.tokens : values.exact).add(value);
			const elements = values.elements.get(value) ?? new Set<string>();
			elements.add(elementBefore(styling, match.index));
			values.elements.set(value, elements);
			api.attributes.set(name, values);
		}
		for (const match of css.matchAll(/attr\(\s*(s-[a-z0-9-]+)/g)) {
			api.freeText.add(match[1] as string);
		}
		for (const match of css.matchAll(/\.(s-(?:[a-z0-9_-]|\\.)+)/g)) {
			api.classes.add((match[1] as string).replace(/\\(.)/g, '$1'));
		}
		for (const match of css.matchAll(/(?:^|[{;\s])(--[\w-]+)\s*:|@property\s+(--[\w-]+)/g)) {
			api.properties.add((match[1] ?? match[2]) as string);
		}
		// @function --s-alpha(--color, --opacity) { … }: the name is defined, and the
		// parameters are defined inside its body
		const parameters: { name: string; start: number; end: number }[] = [];
		for (const match of css.matchAll(/@function\s+(--[\w-]+)\s*\(([^)]*)\)[^{]*\{/g)) {
			api.properties.add(match[1] as string);
			const end = skipBraces(css, match.index + match[0].length - 1);
			for (const parameter of (match[2] as string).matchAll(/--[\w-]+/g)) {
				parameters.push({ name: parameter[0], start: match.index, end });
			}
		}
		for (const match of css.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
			const local = parameters.some(
				(parameter) =>
					parameter.name === match[1] &&
					parameter.start <= match.index &&
					match.index < parameter.end
			);
			if (local) continue;
			api.varUses.push({
				name: match[1] as string,
				fallback: match[2] !== undefined,
				where: `${file}:${lineAt(css, match.index)}`,
			});
		}
	}
	return api;
}
