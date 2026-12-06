/**
 * Shift CSS - Consistency Tests
 *
 * The CSS in src/ is the source of truth. A component or attribute is described
 * in several other places that must agree with it:
 *
 *   package.json exports · src/index.css · registry/registry.json
 *   types/attributes.d.ts · templates/{astro,react,vue} · docs pages · READMEs
 *
 * Each failure names the file to update. Anything these checks cannot parse is
 * reported as a failure rather than skipped. Run with: bun test tests/consistency.test.ts
 */

import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Glob } from 'bun';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(CORE, '../..');
const SRC = join(CORE, 'src');
const DOCS = join(REPO, 'apps/docs/src');

/** Attribute values that are the CSS default, so they need no selector of their own. */
const DEFAULT_VALUES: Record<string, string[]> = {
	's-badge': ['default'],
	's-tooltip-pos': ['top'],
};

/**
 * Attributes with `~=` selectors where a space-separated list is still wrong. Each
 * s-show-on value hides the element outside its range, so "sm lg" hides it everywhere.
 */
const SINGLE_TOKEN_ATTRIBUTES = ['s-show-on'];

/**
 * Bound attributes whose values these checks can't follow, keyed by "file attribute",
 * with the reason. Keep this short: prefer code the checks can read.
 */
const UNCHECKED_BINDINGS: Record<string, string> = {
	'apps/docs/src/components/docs/Demo.astro s-theme':
		"theme 'split' is handled by an earlier branch, so s-theme is only light or dark",
};

/**
 * Utility classes the docs site uses that core does not define yet.
 * Either add the CSS or remove the usage, then delete the entry here.
 */
const KNOWN_MISSING_CLASSES = [
	's--mt-4',
	's--mx-2',
	's-block',
	's-justify-start',
	's-not-italic',
	's-pe-4',
	's-ps-4',
	's-w-64',
];

// =============================================================================
// FILES
// =============================================================================

/** Every file this suite reads, so the last test can check CI runs it when they change */
const filesRead = new Set<string>();
const read = (path: string) => {
	filesRead.add(path);
	return readFileSync(path, 'utf8');
};
/** Repo-relative path with forward slashes, for messages and comparisons. */
const rel = (path: string) => relative(REPO, path).split(sep).join('/');
const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [path];
	});
const cssFilesIn = (dir: string) =>
	readdirSync(join(SRC, dir))
		.filter((file) => file.endsWith('.css'))
		.map((file) => file.slice(0, -'.css'.length))
		.sort();
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '');

/** existsSync, but case-sensitive on every platform (macOS and Windows are not). */
function existsExact(path: string): boolean {
	let dir = REPO;
	for (const part of relative(REPO, path).split(sep)) {
		if (!existsSync(dir) || !readdirSync(dir).includes(part)) return false;
		dir = join(dir, part);
	}
	return true;
}

// =============================================================================
// CSS
// =============================================================================

interface AttributeValues {
	/** Values matched as the whole attribute: [s-flex="col"] */
	exact: Set<string>;
	/** Values matched as one space-separated token: [s-hide-on~="sm"] */
	tokens: Set<string>;
}

interface CssApi {
	attributes: Map<string, AttributeValues>;
	classes: Set<string>;
	/** Attributes whose value the CSS shows as text with attr(), e.g. s-tooltip */
	freeText: Set<string>;
	/** Attribute selectors these checks do not understand (e.g. ^=, *=, case flags) */
	unsupported: string[];
}

const allValues = (values: AttributeValues) => new Set([...values.exact, ...values.tokens]);

const ATTRIBUTE_SELECTOR =
	/^\[(s-(?:[a-z0-9-]|\\:)+)(?:(~?)=(?:"([^"]*)"|'([^']*)'|([a-z0-9-]+)))?\]$/;

function parseCss(files: string[]): CssApi {
	const attributes = new Map<string, AttributeValues>();
	const classes = new Set<string>();
	const freeText = new Set<string>();
	const unsupported: string[] = [];
	for (const file of files) {
		const css = stripComments(read(file));
		for (const [selector] of css.matchAll(/\[s-[^\]]*\]/g)) {
			const match = selector.match(ATTRIBUTE_SELECTOR);
			if (!match) {
				unsupported.push(`${rel(file)}: ${selector}`);
				continue;
			}
			const name = (match[1] as string).replace(/\\:/g, ':');
			const values = attributes.get(name) ?? { exact: new Set(), tokens: new Set() };
			const value = match[3] ?? match[4] ?? match[5];
			if (value) (match[2] ? values.tokens : values.exact).add(value);
			attributes.set(name, values);
		}
		for (const match of css.matchAll(/attr\(\s*(s-[a-z0-9-]+)/g)) freeText.add(match[1] as string);
		for (const match of css.matchAll(/\.(s-(?:[a-z0-9_-]|\\.)+)/g)) {
			classes.add((match[1] as string).replace(/\\(.)/g, '$1'));
		}
	}
	return { attributes, classes, freeText, unsupported };
}

const srcCss = walk(SRC).filter((file) => file.endsWith('.css'));
const api = parseCss(srcCss);
const components = cssFilesIn('components');
const utils = cssFilesIn('utils');
// Compared by full path rather than by a '/components/' substring, so it works with
// Windows separators too
const componentFiles = new Set(components.map((name) => join(SRC, 'components', `${name}.css`)));
const utilityCss = srcCss.filter((file) => !componentFiles.has(file));

/** Is `value` something the CSS styles for `attribute`? */
function valueProblem(attribute: string, value: string, values: AttributeValues): string | null {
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

// =============================================================================
// REGISTRY
// =============================================================================

interface RegistryEntry {
	files: { css: string };
	attributes: string[];
	registryDependencies: string[];
}

const registry = JSON.parse(read(join(CORE, 'registry/registry.json')));
const entries: Record<string, RegistryEntry> = registry.components;
const templates: Record<string, Record<string, string>> = registry.templates;

/** A component's registryDependencies, followed transitively (as the CLI installs them). */
function dependencyClosure(name: string): string[] {
	const found = new Set<string>();
	const visit = (current: string) => {
		for (const dep of entries[current]?.registryDependencies ?? []) {
			if (dep !== name && !found.has(dep) && entries[dep]) {
				found.add(dep);
				visit(dep);
			}
		}
	};
	visit(name);
	return [...found];
}

/** CSS that can style an element of this component: its own, its dependencies', utilities. */
function componentScope(name: string): CssApi {
	const own = [name, ...dependencyClosure(name)]
		.map((item) => entries[item])
		.filter((entry) => entry !== undefined)
		.map((entry) => join(SRC, entry.files.css));
	return parseCss([...own, ...utilityCss]);
}

// =============================================================================
// TYPES
// =============================================================================

interface TypeUnion {
	/** String literals the type allows */
	values: string[];
	/** Accepts any string */
	free: boolean;
	/** Space-separated list types such as `${ShiftBreakpoint} ${ShiftBreakpoint}`: the values each allows */
	lists: string[][];
	/** Type names that could not be resolved to literals */
	unresolved: string[];
}

/** Resolve a `|`-separated type to its string literals, following `type X = …` aliases. */
function resolveUnion(type: string, aliases: Map<string, string>, seen = new Set<string>()) {
	const union: TypeUnion = { values: [], free: false, lists: [], unresolved: [] };
	for (const raw of type.split('|')) {
		const part = raw.trim();
		if (part === '') continue;
		const literal = part.match(/^'([^']*)'$|^"([^"]*)"$/);
		if (literal) {
			const value = literal[1] ?? literal[2] ?? '';
			if (value !== '') union.values.push(value);
		} else if (part === 'string') {
			union.free = true;
		} else if (['boolean', 'true', 'false', 'undefined', 'null'].includes(part)) {
			// Presence-only or absent: no attribute value to check
		} else if (/^`[^`]*`$/.test(part)) {
			// A list such as `${ShiftBreakpoint} ${ShiftBreakpoint}`: each space-separated slot
			// is a literal or a ${Type} that resolves to literals. `${string}` accepts any text.
			const list: string[] = [];
			for (const slot of part.slice(1, -1).split(' ')) {
				const placeholder = slot.match(/^\$\{\s*(\w+)\s*\}$/);
				if (!placeholder && !/^[a-z0-9-]+$/.test(slot)) {
					union.unresolved.push(part);
					break;
				}
				const inner = placeholder
					? resolveUnion(placeholder[1] as string, aliases)
					: resolveUnion(`'${slot}'`, aliases);
				if (inner.lists.length > 0 || (inner.values.length === 0 && !inner.free)) {
					union.unresolved.push(part);
					break;
				}
				list.push(...inner.values);
				union.free ||= inner.free;
				union.unresolved.push(...inner.unresolved);
			}
			union.lists.push([...new Set(list)]);
		} else if (aliases.has(part) && !seen.has(part)) {
			seen.add(part);
			const inner = resolveUnion(aliases.get(part) as string, aliases, seen);
			union.values.push(...inner.values);
			union.free ||= inner.free;
			union.lists.push(...inner.lists);
			union.unresolved.push(...inner.unresolved);
		} else if (!seen.has(part)) {
			union.unresolved.push(part);
		}
	}
	return union;
}

const typeAliases = (code: string) =>
	new Map(
		[...stripComments(code).matchAll(/(?:export\s+)?type\s+(\w+)\s*=([^;]+);/g)].map(
			(match) => [match[1] as string, match[2] as string] as const
		)
	);

const attributesDts = read(join(CORE, 'types/attributes.d.ts'));

/** ShiftAttributes keys and the union each one allows. */
function parseTypes(): Map<string, TypeUnion> {
	const aliases = typeAliases(attributesDts);
	const body = stripComments(attributesDts).match(
		/export\s+interface\s+ShiftAttributes\s*\{([\s\S]*?)\n\}/
	);
	const result = new Map<string, TypeUnion>();
	for (const match of (body?.[1] ?? '').matchAll(/['"](s-[a-z0-9:-]+)['"]\?:\s*([^;]+);/g)) {
		result.set(match[1] as string, resolveUnion(match[2] as string, aliases));
	}
	return result;
}

// =============================================================================
// MARKUP
// =============================================================================

interface MarkupAttribute {
	name: string;
	/** Literal value: s-btn="primary" */
	literal?: string;
	/** Bound expression: s-btn={variant}, :s-btn="variant" */
	expression?: string;
}

interface Tag {
	attributes: MarkupAttribute[];
	/** Repo-relative file path */
	file: string;
	where: string;
}

/** Index just past the string or {…} block that starts at `start`. */
function skipBlock(source: string, start: number): number {
	const open = source[start] as string;
	if (open === '{') {
		let depth = 0;
		for (let i = start; i < source.length; i++) {
			const char = source[i] as string;
			if (char === '"' || char === "'" || char === '`') {
				i = skipBlock(source, i) - 1;
			} else if (char === '{') {
				depth++;
			} else if (char === '}' && --depth === 0) {
				return i + 1;
			}
		}
		return source.length;
	}
	for (let i = start + 1; i < source.length; i++) {
		if (source[i] === '\\') i++;
		else if (open === '`' && source.startsWith('${', i)) i = skipBlock(source, i + 1) - 1;
		else if (source[i] === open) return i + 1;
	}
	return source.length;
}

/**
 * Find HTML/JSX/Vue/Astro tags. Unlike a `<[^>]*>` regex, this skips over quoted
 * values and {…} expressions, so `onclick={() => go()}` does not end the tag early.
 */
function findTags(source: string, file: string): Tag[] {
	const tags: Tag[] = [];
	const tagStart = /<([A-Za-z][\w.:-]*)(?=[\s/>])/g;
	for (const start of source.matchAll(tagStart)) {
		const attributes: MarkupAttribute[] = [];
		let i = (start.index as number) + start[0].length;
		let closed = false;
		while (i < source.length && i - (start.index as number) < 5000) {
			const char = source[i] as string;
			if (char === '>') {
				closed = true;
				break;
			}
			if (/\s|\//.test(char)) {
				i++;
				continue;
			}
			if (char === '{') {
				i = skipBlock(source, i); // {...rest}
				continue;
			}
			const name = source.slice(i).match(/^[^\s=>/"'{}]+/)?.[0];
			if (!name) {
				i++;
				continue;
			}
			i += name.length;
			const equals = source.slice(i).match(/^\s*=\s*/);
			if (!equals) {
				attributes.push({ name });
				continue;
			}
			i += equals[0].length;
			const valueStart = source[i] as string;
			let value: string;
			let braced = false;
			if (valueStart === '"' || valueStart === "'") {
				const end = skipBlock(source, i);
				value = source.slice(i + 1, end - 1);
				i = end;
			} else if (valueStart === '{') {
				const end = skipBlock(source, i);
				value = source.slice(i + 1, end - 1);
				braced = true;
				i = end;
			} else {
				value = source.slice(i).match(/^[^\s>]+/)?.[0] ?? '';
				i += value.length;
			}
			const bound = braced || name.startsWith(':') || name.startsWith('v-bind:');
			const cleanName = name.replace(/^(v-bind)?:/, '');
			attributes.push(
				bound ? { name: cleanName, expression: value } : { name: cleanName, literal: value }
			);
		}
		if (!closed) continue; // not a tag (e.g. a generic or a comparison)
		const line = source.slice(0, start.index).split('\n').length;
		tags.push({ attributes, file: rel(file), where: `${rel(file)}:${line}` });
	}
	return tags;
}

const CLASS_ATTRIBUTES = new Set(['class', 'className', 'class:list']);
interface Classes {
	names: string[];
	error?: string;
}

const shiftClasses = (text: string) => text.split(/\s+/).filter((name) => name.startsWith('s-'));

/**
 * The s-* classes a bound class expression can produce. Understands strings, template
 * literals, `a ? b : c`, `a && b`, `a || b`, `a ?? b`, arrays, `{ 'class': condition }`
 * objects, `const`s, and the user's own `class`/`className` prop (a pass-through, so none of
 * ours). Anything else, and any class name built at runtime (`s-p-${size}`), is an error.
 */
function classesIn(code: string, source: string, depth = 0): Classes {
	const expression = code.trim();
	const fail = (error: string): Classes => ({ names: [], error });
	if (depth > 10) return fail(`can't follow "${expression}"`);
	const inner = (part: string) => classesIn(part, source, depth + 1);
	const merge = (parts: Classes[]): Classes =>
		parts.find((part) => part.error) ?? { names: parts.flatMap((part) => part.names) };
	if (['', 'undefined', 'null', 'true', 'false'].includes(expression)) return { names: [] };

	const ternary = splitTernary(expression);
	if (ternary && 'error' in ternary) return fail(ternary.error);
	if (ternary) return merge([inner(ternary.whenTrue), inner(ternary.whenFalse)]);
	for (const operator of ['??', '||']) {
		const operands = splitTopLevel(expression, operator);
		if (operands.length > 1) return merge(operands.map(inner));
	}
	// In `a && b` only the last operand can be a class; the others are conditions
	const conditions = splitTopLevel(expression, '&&');
	if (conditions.length > 1) return inner(conditions[conditions.length - 1] as string);

	const masked = maskNested(expression);
	const wraps = (open: string, close: string) =>
		expression.startsWith(open) && masked.indexOf(close) === masked.length - 1;
	if (wraps('(', ')')) return inner(expression.slice(1, -1));
	if (wraps('[', ']')) {
		const items = splitTopLevel(expression.slice(1, -1), ',');
		return merge(items.map((item) => inner(item.trim().replace(/^\.\.\./, ''))));
	}
	if (wraps('{', '}')) {
		// { 's-a s-b': condition, plain: condition, [computed]: condition, ...spread }
		const entries = splitTopLevel(expression.slice(1, -1), ',');
		return merge(
			entries.map((entry) => {
				const key = (splitTopLevel(entry, ':')[0] as string).trim();
				if (key.startsWith('...')) return inner(key.slice(3));
				if (key.startsWith('[') && key.endsWith(']')) return inner(key.slice(1, -1));
				if (/^[\w$]+$/.test(key)) return { names: [] }; // a bare key can't contain '-'
				return inner(key);
			})
		);
	}
	const quoted = expression.match(/^'([^']*)'$|^"([^"]*)"$/);
	if (quoted) return { names: shiftClasses((quoted[1] ?? quoted[2]) as string) };
	if (expression.startsWith('`') && skipBlock(expression, 0) === expression.length) {
		// Static text, with \0 where each ${…} goes; the ${…} parts are class expressions too
		let text = '';
		const parts: Classes[] = [];
		for (let i = 1; i < expression.length - 1; i++) {
			if (expression.startsWith('${', i)) {
				const end = skipBlock(expression, i + 1);
				parts.push(inner(expression.slice(i + 2, end - 1)));
				text += '\0';
				i = end - 1;
			} else {
				text += expression[i];
			}
		}
		const built = text.split(/\s+/).find((token) => /\0/.test(token) && token.includes('s-'));
		if (built) {
			return fail(`"${built.replace(/\0/g, '…')}" is built at runtime; write the class names out`);
		}
		return merge([{ names: shiftClasses(text.replace(/\S*\0\S*/g, '')) }, ...parts]);
	}
	const identifier = expression.match(/^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)$/);
	if (identifier) {
		const name = (identifier[1] as string).replace(/\$/g, '\\$');
		const constant = stripComments(source).match(new RegExp(`\\bconst\\s+${name}\\s*=([^;]+);`));
		if (constant && identifier[0] === identifier[1]) return inner(constant[1] as string);
		// The user's own classes: `class: className` in Astro, or a string prop
		const prop = new RegExp(
			`(?<![\\w$.])(?:class(?:Name)?\\s*:\\s*${name}(?![\\w$])|${name}\\??:\\s*string\\b)`
		);
		if (prop.test(source)) return { names: [] };
	}
	return fail(`can't follow "${expression}"`);
}

/** s-* utility classes in class="…", className="…", class={…}, :class="…", class:list={…} */
function classesOf(attribute: MarkupAttribute, source: string): Classes {
	if (!CLASS_ATTRIBUTES.has(attribute.name)) return { names: [] };
	if (attribute.expression === undefined) return { names: shiftClasses(attribute.literal ?? '') };
	const result = classesIn(attribute.expression, source);
	if (!result.error) return result;
	return {
		names: [],
		error: `can't check ${attribute.name}={${attribute.expression.trim()}}: ${result.error}`,
	};
}

/**
 * Mask quoted strings and anything inside (), [] or {} so operators can be found at the top
 * level of an expression. The result has the same length as `code`.
 */
function maskNested(code: string): string {
	let masked = '';
	let depth = 0;
	for (let i = 0; i < code.length; i++) {
		const char = code[i] as string;
		if (char === '"' || char === "'" || char === '`') {
			const end = skipBlock(code, i);
			masked += '_'.repeat(end - i);
			i = end - 1;
		} else if ('([{'.includes(char)) {
			masked += depth++ === 0 ? char : '_';
		} else if (')]}'.includes(char)) {
			masked += --depth === 0 ? char : '_';
		} else {
			masked += depth === 0 ? char : '_';
		}
	}
	return masked;
}

/** Split `code` at each `separator` outside strings and brackets. */
function splitTopLevel(code: string, separator: string): string[] {
	const masked = maskNested(code);
	const parts: string[] = [];
	let start = 0;
	for (let i = masked.indexOf(separator); i >= 0; i = masked.indexOf(separator, start)) {
		parts.push(code.slice(start, i));
		start = i + separator.length;
	}
	parts.push(code.slice(start));
	return parts;
}

/** `condition ? whenTrue : whenFalse` at the top level of `code`, or null if there is none. */
function splitTernary(
	code: string
): { condition: string; whenTrue: string; whenFalse: string } | { error: string } | null {
	const masked = maskNested(code);
	const isTernary = (i: number) =>
		masked[i] === '?' && masked[i - 1] !== '?' && !['?', '.'].includes(masked[i + 1] as string);
	let question = 0;
	while (question < masked.length && !isTernary(question)) question++;
	if (question === 0 || question === masked.length) return null;
	let nested = 0;
	let colon = -1;
	for (let i = question + 1; i < masked.length && colon < 0; i++) {
		if (isTernary(i)) nested++;
		else if (masked[i] === ':' && nested-- === 0) colon = i;
	}
	if (colon < 0) return { error: 'unbalanced ternary' };
	return {
		condition: code.slice(0, question).trim(),
		whenTrue: code.slice(question + 1, colon),
		whenFalse: code.slice(colon + 1),
	};
}

type Evaluation = { values: string[] } | { error: string };

const IDENTIFIER = /^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)$/;
const COMPARISON =
	/^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)\s*(===|!==|==|!=)\s*(?:'([^']*)'|"([^"]*)")$/;

/** The string literal union a prop is declared with, e.g. `variant?: 'primary' | 'accent';` */
function propValues(name: string, source: string): Evaluation {
	// Prop declarations end in ';'; a defaults object entry (`size: 'md',`) does not
	const declaration = stripComments(source).match(
		new RegExp(`(?<![\\w$.])${name}\\??:\\s*([^;,{}()=]+);`)
	);
	if (!declaration) return { error: `no type found for "${name}"` };
	const union = resolveUnion(declaration[1] as string, typeAliases(source));
	if (union.free || union.lists.length > 0 || union.unresolved.length > 0) {
		return { error: `"${name}" is not typed as a union of string literals` };
	}
	// Defaults are values too, and nothing typechecks them in Astro and Vue templates:
	// `{ variant = 'primary' } = Astro.props` and `withDefaults(…, { variant: 'primary' })`
	const code = stripComments(source);
	const literal = `(?:'([^']*)'|"([^"]*)")`;
	const defaults = [
		// Only inside a destructuring pattern, so `size="sm"` in markup doesn't count
		...code.matchAll(new RegExp(`(?<=[{,]\\s*)${name}\\s*=\\s*${literal}\\s*(?=[,}])`, 'g')),
		...(code.match(/withDefaults\([\s\S]*?\{([\s\S]*?)\}\s*\)/)?.[1] ?? '').matchAll(
			new RegExp(`(?<![\\w$.])${name}\\s*:\\s*${literal}`, 'g')
		),
	].map((match) => (match[1] ?? match[2]) as string);
	return { values: [...new Set([...union.values, ...defaults])] };
}

/**
 * Every value a bound expression can produce. Understands literals, props (`variant`,
 * `props.variant`), `a ?? b`, `a || b`, and ternaries on `prop === 'literal'`, narrowing the
 * prop in each branch. Anything else is an error rather than a guess.
 */
function expressionValues(
	expression: string,
	source: string,
	narrowed = new Map<string, string[]>()
): Evaluation {
	const code = expression.trim();
	const masked = maskNested(code);
	const evaluate = (part: string, scope = narrowed) => expressionValues(part, source, scope);
	const union = (...parts: Evaluation[]): Evaluation => {
		const failed = parts.find((part) => 'error' in part);
		if (failed) return failed;
		return { values: parts.flatMap((part) => ('values' in part ? part.values : [])) };
	};

	// cond ? a : b (lowest precedence, so split on it first)
	const ternary = splitTernary(code);
	if (ternary && 'error' in ternary) return ternary;
	if (ternary) {
		const { condition, whenTrue, whenFalse } = ternary;
		if (IDENTIFIER.test(condition)) return union(evaluate(whenTrue), evaluate(whenFalse));
		const compare = condition.match(COMPARISON);
		if (!compare) return { error: `can't follow the condition "${condition}"` };
		const name = compare[1] as string;
		const literal = (compare[3] ?? compare[4]) as string;
		const all = narrowed.get(name) ?? propValues(name, source);
		if (!Array.isArray(all) && 'error' in all) return all;
		const values = Array.isArray(all) ? all : all.values;
		const matching = new Map(narrowed).set(name, values.includes(literal) ? [literal] : []);
		const others = new Map(narrowed).set(
			name,
			values.filter((value) => value !== literal)
		);
		const equal = compare[2]?.startsWith('=');
		return union(
			evaluate(whenTrue, equal ? matching : others),
			evaluate(whenFalse, equal ? others : matching)
		);
	}

	for (const operator of ['??', '||']) {
		const index = masked.indexOf(operator);
		if (index >= 0) {
			return union(evaluate(code.slice(0, index)), evaluate(code.slice(index + 2)));
		}
	}

	if (masked.startsWith('(') && masked.endsWith(')') && masked.indexOf(')') === masked.length - 1) {
		return evaluate(code.slice(1, -1));
	}
	const literal = code.match(/^(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)$/);
	if (literal) {
		const value = (literal[1] ?? literal[2] ?? literal[3]) as string;
		return { values: value === '' ? [] : [value] };
	}
	// Absent, or present with no value
	if (['undefined', 'null', 'true', 'false'].includes(code)) return { values: [] };
	const identifier = code.match(IDENTIFIER);
	if (identifier) {
		const name = identifier[1] as string;
		const known = narrowed.get(name);
		return known ? { values: known } : propValues(name, source);
	}
	return { error: `can't follow the expression "${code}"` };
}

/** Problems with the s-* attributes and utility classes on one tag, checked against `scope`. */
function tagProblems(tag: Tag, scope: CssApi, source: string, context: string): string[] {
	const problems: string[] = [];
	for (const attribute of tag.attributes) {
		const classes = classesOf(attribute, source);
		if (classes.error) problems.push(`${tag.where}: ${classes.error}`);
		for (const name of classes.names) {
			if (!scope.classes.has(name) && !KNOWN_MISSING_CLASSES.includes(name)) {
				problems.push(`${tag.where}: class ${name} is not defined in src/`);
			}
		}
		if (!attribute.name.startsWith('s-')) continue;
		// A name built at runtime, e.g. `<element s-${component}>` in a CLI template string
		if (attribute.name.includes('$')) continue;
		const values = scope.attributes.get(attribute.name);
		if (!values) {
			problems.push(`${tag.where}: ${attribute.name} has no matching CSS${context}`);
			continue;
		}
		if (scope.freeText.has(attribute.name)) continue; // any text, e.g. s-tooltip="Save"
		if (attribute.literal !== undefined && attribute.literal !== '') {
			const problem = valueProblem(attribute.name, attribute.literal, values);
			if (problem) problems.push(`${tag.where}: ${problem}${context}`);
		}
		if (attribute.expression !== undefined) {
			if (UNCHECKED_BINDINGS[`${tag.file} ${attribute.name}`]) continue;
			const result = expressionValues(attribute.expression, source);
			if ('error' in result) {
				problems.push(
					`${tag.where}: can't check ${attribute.name}={${attribute.expression.trim()}}: ${result.error}`
				);
				continue;
			}
			for (const value of result.values) {
				const problem = valueProblem(attribute.name, value, values);
				if (problem) problems.push(`${tag.where}: can be set to ${problem}${context}`);
			}
		}
	}
	return problems;
}

// =============================================================================
// TESTS
// =============================================================================

test('the binding readers handle the forms they claim to', () => {
	const source = `interface Props { variant?: 'primary' | 'accent'; class?: string; }
const { variant = 'primary', class: className } = Astro.props;
const extra = 's-p-4';`;
	const values = (code: string) => {
		const result = expressionValues(code, source);
		return 'error' in result ? result : [...new Set(result.values)].sort();
	};
	const classes = (code: string) => {
		const result = classesIn(code, source);
		return result.error ? result : [...new Set(result.names)].sort();
	};
	expect(values("variant ?? 'primary'")).toEqual(['accent', 'primary']);
	expect(values("variant === 'accent' ? variant ?? 'primary' : undefined")).toEqual([
		'accent',
		'primary',
	]);
	expect(values("variant !== 'accent' ? variant : 'accent'")).toEqual(['accent', 'primary']);
	// `??` binds tighter than `?:`, so this condition is `variant ?? 'x'`, which isn't followed
	expect(values("variant ?? 'x' ? 'primary' : 'accent'")).toHaveProperty('error');
	expect(classes("active ? className ?? '' : ''")).toEqual([]);
	expect(classes("active ? extra ?? '' : 's-m-2'")).toEqual(['s-m-2', 's-p-4']);
	expect(classes(`[className, { 's-gap-2': active }, \`s-m-2 \${extra}\`]`)).toEqual([
		's-gap-2',
		's-m-2',
		's-p-4',
	]);
	expect(classes(`\`s-p-\${size}\``)).toHaveProperty('error');
	expect(classes('cn(className)')).toHaveProperty('error');
});

test('the CSS uses only attribute selectors these checks understand', () => {
	// Anything else (^=, *=, |=, case flags) would be silently missed by every check below
	expect(api.unsupported).toEqual([]);
});

describe('package.json exports', () => {
	const pkg = JSON.parse(read(join(CORE, 'package.json')));
	const exports: Record<string, unknown> = pkg.exports;

	test('every component and util file has a subpath export', () => {
		const missing = [
			...components.map((name) => [`./components/${name}`, `./dist/components/${name}.css`]),
			...utils.map((name) => [`./utils/${name}`, `./dist/utils/${name}.css`]),
		]
			.filter(([key, target]) => exports[key as string] !== target)
			.map(([key, target]) => `package.json exports: add "${key}": "${target}"`);
		expect(missing).toEqual([]);
	});

	test('no export points at a missing source file', () => {
		const stale = Object.keys(exports)
			.filter((key) => /^\.\/(components|utils)\//.test(key))
			.filter((key) => !existsExact(join(SRC, `${key.slice(2)}.css`)))
			.map((key) => `package.json exports: remove "${key}" (no src/${key.slice(2)}.css)`);
		expect(stale).toEqual([]);
	});
});

test('src/index.css imports every component and util into the right layer', () => {
	// Comments stripped so a commented-out @import does not count
	const index = stripComments(read(join(SRC, 'index.css')));
	const imports = new Set(
		[...index.matchAll(/@import\s+(?:"([^"]+)"|'([^']+)')\s+layer\(([\w.]+)\)/g)].map(
			(match) => `${match[1] ?? match[2]} ${match[3]}`
		)
	);
	const missing = [
		...components.map((name) => `./components/${name}.css shift.core`),
		...utils.map((name) => `./utils/${name}.css shift.utils`),
	]
		.filter((entry) => !imports.has(entry))
		.map((entry) => {
			const [path, layer] = entry.split(' ');
			return `src/index.css: add @import "${path}" layer(${layer});`;
		});
	expect(missing).toEqual([]);
});

describe('registry/registry.json', () => {
	test('has an entry for each component, and only those', () => {
		expect(Object.keys(entries).sort()).toEqual(components);
		expect(Object.keys(templates).sort()).toEqual(components);
	});

	test('file and template paths exist (case-sensitive)', () => {
		const missing = [
			...Object.values(entries).map((entry) => `src/${entry.files.css}`),
			...Object.values(templates).flatMap((set) => Object.values(set)),
		].filter((path) => !existsExact(join(CORE, path)));
		expect(missing).toEqual([]);
	});

	test('every component has astro, react and vue templates', () => {
		const missing = components.flatMap((name) =>
			['astro', 'react', 'vue']
				.filter((framework) => !templates[name]?.[framework])
				.map((framework) => `registry templates.${name}: add a ${framework} template`)
		);
		expect(missing).toEqual([]);
	});

	test('every file in templates/ is listed in the registry', () => {
		const listed = new Set(Object.values(templates).flatMap((set) => Object.values(set)));
		const unlisted = walk(join(CORE, 'templates'))
			.map((file) => relative(CORE, file).split(sep).join('/'))
			.filter((path) => !listed.has(path))
			.map((path) => `${path} is not in registry templates (the CLI can't install it)`);
		expect(unlisted).toEqual([]);
	});

	test('registryDependencies name registry components', () => {
		const unknown = Object.entries(entries).flatMap(([name, entry]) =>
			entry.registryDependencies
				.filter((dep) => !entries[dep])
				.map((dep) => `registry ${name}: registryDependencies "${dep}" is not a component`)
		);
		expect(unknown).toEqual([]);
	});

	test('listed attributes match the ones each component CSS uses', () => {
		const problems: string[] = [];
		const cssOf = (entry: RegistryEntry) => parseCss([join(SRC, entry.files.css)]).attributes;
		for (const [name, entry] of Object.entries(entries)) {
			const deps = dependencyClosure(name).map((dep) => entries[dep] as RegistryEntry);
			const own = cssOf(entry);
			const usable = new Set([...own.keys(), ...deps.flatMap((dep) => [...cssOf(dep).keys()])]);
			const listed = new Set([...entry.attributes, ...deps.flatMap((dep) => dep.attributes)]);
			for (const attribute of entry.attributes) {
				if (!usable.has(attribute)) {
					problems.push(
						`registry ${name}: "${attribute}" is not used by ${entry.files.css} or its registryDependencies`
					);
				}
			}
			for (const attribute of own.keys()) {
				if (!listed.has(attribute)) {
					problems.push(`registry ${name}: add "${attribute}" to attributes`);
				}
			}
		}
		expect(problems).toEqual([]);
	});
});

describe('types', () => {
	const types = parseTypes();

	test('ShiftAttributes has a key for every attribute in the CSS, and only those', () => {
		const missing = [...api.attributes.keys()]
			.filter((name) => !types.has(name))
			.map((name) => `ShiftAttributes: add '${name}'`);
		const stale = [...types.keys()]
			.filter((name) => !api.attributes.has(name))
			.map((name) => `ShiftAttributes: remove '${name}' (no CSS uses it)`);
		expect([...missing, ...stale]).toEqual([]);
	});

	test('every ShiftAttributes type resolves to string literals', () => {
		const unresolved = [...types].flatMap(([name, union]) =>
			union.unresolved.map((part) => `ShiftAttributes '${name}': can't resolve type "${part}"`)
		);
		expect(unresolved).toEqual([]);
	});

	test('value unions match the values the CSS styles', () => {
		const problems: string[] = [];
		for (const [name, values] of api.attributes) {
			const cssValues = allValues(values);
			const union = types.get(name);
			if (union === undefined) continue;
			if (union.free !== api.freeText.has(name)) {
				problems.push(
					union.free
						? `'${name}': typed as any string, but the CSS only styles specific values; list them`
						: `'${name}': the CSS shows the value as text (attr()), so type it as string`
				);
				continue;
			}
			if (union.free) continue;
			for (const list of union.lists) {
				if (SINGLE_TOKEN_ATTRIBUTES.includes(name)) {
					problems.push(`'${name}': takes a single value; remove the list type`);
					break;
				}
				for (const value of list) {
					if (!values.tokens.has(value)) {
						problems.push(
							`'${name}': '${value}' can't be part of a list (no [${name}~="${value}"] selector); remove it from the list type`
						);
					}
				}
			}
			const defaults = DEFAULT_VALUES[name] ?? [];
			for (const value of cssValues) {
				if (!union.values.includes(value)) problems.push(`'${name}': add '${value}' to its type`);
			}
			for (const value of union.values) {
				if (!cssValues.has(value) && !defaults.includes(value)) {
					problems.push(`'${name}': '${value}' has no CSS; remove it from the type`);
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test('types/index.d.ts re-exports every type in attributes.d.ts', () => {
		const declared = [...attributesDts.matchAll(/export\s+(?:type|interface)\s+(\w+)/g)].map(
			(match) => match[1] as string
		);
		const index = stripComments(read(join(CORE, 'types/index.d.ts')));
		const reexported = new Set(index.match(/\b\w+\b/g) ?? []);
		const missing = declared
			.filter((name) => !reexported.has(name))
			.map((name) => `types/index.d.ts: add ${name} to the export list`);
		expect(missing).toEqual([]);
	});
});

test('templates only use attributes, values and classes their component styles', () => {
	// Literal and bound values are checked against the template's own component CSS, its
	// registryDependencies and the utility CSS. A size only button.css defines does not pass
	// for a modal. React templates are also typechecked; Vue and Astro templates are not.
	const problems: string[] = [];
	for (const [component, set] of Object.entries(templates)) {
		const entry = entries[component];
		if (!entry) continue; // reported by the registry tests
		const scope = componentScope(component);
		for (const path of Object.values(set)) {
			const file = join(CORE, path);
			if (!existsSync(file)) continue; // reported by the registry tests
			const source = read(file);
			for (const tag of findTags(source, file)) {
				problems.push(...tagProblems(tag, scope, source, ` in ${entry.files.css}`));
			}
		}
	}
	expect(problems).toEqual([]);
});

test('every component has a docs page', () => {
	const missing = components
		.filter((name) => !existsExact(join(DOCS, 'content/docs/components', `${name}.mdx`)))
		.map((name) => `apps/docs/src/content/docs/components/${name}.mdx`);
	expect(missing).toEqual([]);
});

describe('docs, READMEs, fixtures and CLI snippets', () => {
	const files = [
		...walk(join(CORE, 'tests/e2e/fixtures')),
		...walk(DOCS).filter((file) => /\.(mdx|astro)$/.test(file)),
		...walk(join(REPO, 'packages/cli/src')).filter((file) => file.endsWith('.ts')),
		join(REPO, 'README.md'),
		join(REPO, 'AGENTS.md'),
		join(REPO, 'CONTRIBUTING.md'),
		join(CORE, 'README.md'),
	];
	const tagsByFile = files.map((file) => {
		const source = read(file);
		return { source, tags: findTags(source, file) };
	});

	test('only use attributes, values and classes the CSS defines', () => {
		// Checked against the whole package: an element in the docs can combine any components
		const problems = tagsByFile.flatMap(({ source, tags }) =>
			tags.flatMap((tag) => tagProblems(tag, api, source, ''))
		);
		expect(problems).toEqual([]);
	});

	test('UNCHECKED_BINDINGS entries are still used', () => {
		const used = new Set(
			tagsByFile.flatMap(({ tags }) =>
				tags.flatMap((tag) =>
					tag.attributes
						.filter((attribute) => attribute.expression !== undefined)
						.map((attribute) => `${tag.file} ${attribute.name}`)
				)
			)
		);
		const stale = Object.keys(UNCHECKED_BINDINGS)
			.filter((key) => !used.has(key))
			.map((key) => `remove '${key}' from UNCHECKED_BINDINGS`);
		expect(stale).toEqual([]);
	});

	test('KNOWN_MISSING_CLASSES has no fixed entries', () => {
		const used = new Set(
			tagsByFile.flatMap(({ source, tags }) =>
				tags.flatMap((tag) =>
					tag.attributes.flatMap((attribute) => classesOf(attribute, source).names)
				)
			)
		);
		const fixed = KNOWN_MISSING_CLASSES.filter(
			(name) => api.classes.has(name) || !used.has(name)
		).map((name) => `remove '${name}' from KNOWN_MISSING_CLASSES`);
		expect(fixed).toEqual([]);
	});
});

test('CI runs this suite when any file it reads changes', () => {
	// Keep last: it checks the files every test above read
	const ci = read(join(REPO, '.github/workflows/ci.yml'));
	const filter = ci.match(/\n(\s+)consistency:\n((?:\1\s+(?:-.*|#.*)\n)+)/);
	const globs = [...(filter?.[2] ?? '').matchAll(/-\s*'([^']+)'/g)].map(
		(match) => new Glob(match[1] as string)
	);
	expect(globs.length).toBeGreaterThan(0);
	const uncovered = [...filesRead]
		.map(rel)
		.filter((path) => !globs.some((glob) => glob.match(path)))
		.map((path) => `.github/workflows/ci.yml consistency filter: add '${path}'`);
	expect(uncovered).toEqual([]);
});
