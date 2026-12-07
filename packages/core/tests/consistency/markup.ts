/**
 * Reading markup (HTML, JSX, Vue, Astro, MDX) and the expressions bound to its attributes.
 * Anything these readers can't follow is reported as an error, never skipped.
 */

import { type AttributeValues, type CssApi, elementProblem, valueProblem } from './css.ts';
import { blank, lineAt, rel, skipBraces, skipString, stripTsComments } from './files.ts';
import { CLASS_HELPERS, KNOWN_MISSING_CLASSES, UNCHECKED_BINDINGS } from './lists.ts';
import {
	ABSENT,
	attributeAliases,
	FALSE,
	isMarker,
	resolveUnion,
	showValue,
	TRUE,
	typeAliases,
} from './typing.ts';

// =============================================================================
// FILES AND TAGS
// =============================================================================

/** The markup syntax a file uses */
export type Framework = 'react' | 'vue' | 'astro' | 'html';

export function frameworkOf(file: string): Framework {
	if (/\.[jt]sx$/.test(file)) return 'react';
	if (file.endsWith('.vue')) return 'vue';
	if (/\.(astro|mdx)$/.test(file)) return 'astro';
	return 'html';
}

const FENCE_FRAMEWORKS: Record<string, Framework> = {
	jsx: 'react',
	tsx: 'react',
	vue: 'vue',
	astro: 'astro',
	html: 'html',
};

export interface Fence {
	start: number;
	end: number;
	lang: string;
}

/** ``` fenced code blocks in Markdown/MDX */
export function fencesOf(text: string, file: string): Fence[] {
	if (!/\.(md|mdx)$/.test(file)) return [];
	return [
		...text.matchAll(/^([ \t]*)(`{3,}|~{3,})[ \t]*([\w-]*)[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm),
	].map((match) => ({
		start: match.index,
		end: match.index + match[0].length,
		lang: (match[3] as string).toLowerCase(),
	}));
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' };

/**
 * The text the readers scan: HTML and MDX comments blanked (they render nothing), entities
 * decoded (&lt;div s-x&gt; in docs is an example to check). Line breaks are kept.
 */
export function prepare(source: string, file: string): string {
	if (/\.(ts|js)$/.test(file)) return stripTsComments(source);
	let text = source.replace(/<!--[\s\S]*?-->/g, blank);
	if (file.endsWith('.mdx')) {
		// {/* one comment */} outside code fences; CSS such as `[s-btn] { /* a */ … }` is not one
		const fences = fencesOf(text, file);
		text = text.replace(/\{\s*\/\*(?:(?!\*\/)[\s\S])*\*\/\s*\}/g, (comment, offset: number) =>
			fences.some((fence) => fence.start <= offset && offset < fence.end) ? comment : blank(comment)
		);
	}
	return text.replace(/&(lt|gt|quot|#39|amp);/g, (_, name: string) => ENTITIES[name] as string);
}

export interface MarkupAttribute {
	/** Attribute name; '...' for a spread ({...rest}, v-bind="obj") */
	name: string;
	/** Literal value: s-btn="primary". undefined with no expression: a bare attribute */
	literal?: string;
	/** Bound expression: s-btn={variant}, :s-btn="variant" */
	expression?: string;
}

export interface Tag {
	name: string;
	attributes: MarkupAttribute[];
	framework: Framework;
	/** Repo-relative file path */
	file: string;
	where: string;
	start: number;
	end: number;
	/** Never reached `>`: reported when it has s-* attributes or classes */
	unclosed: boolean;
}

const VUE_MODIFIERS = /\.(attr)$/;

/**
 * Find HTML/JSX/Vue/Astro tags in prepared text. Unlike a `<[^>]*>` regex, this skips over
 * quoted values and {…} expressions, so `onclick={() => go()}` does not end the tag early.
 */
export function findTags(text: string, file: string): Tag[] {
	const tags: Tag[] = [];
	const fences = fencesOf(text, file);
	const baseFramework = frameworkOf(file);
	for (const start of text.matchAll(/<([A-Za-z][\w.:-]*)(?=[\s/>])/g)) {
		const attributes: MarkupAttribute[] = [];
		let i = start.index + start[0].length;
		let closed = false;
		while (i < text.length) {
			const char = text[i] as string;
			if (char === '>') {
				closed = true;
				break;
			}
			if (char === '<') break; // another tag starts: this one never closed
			if (/\s|\//.test(char)) {
				i++;
				continue;
			}
			if (char === '{') {
				const end = skipBraces(text, i);
				const inner = text.slice(i + 1, end - 1).trim();
				if (inner.startsWith('...')) attributes.push({ name: '...', expression: inner.slice(3) });
				i = end;
				continue;
			}
			const name = text.slice(i).match(/^[^\s=>/"'{}<]+/)?.[0];
			if (!name) {
				i++;
				continue;
			}
			i += name.length;
			const equals = text.slice(i).match(/^\s*=\s*/);
			const cleanName = normalizeName(name.replace(/^(v-bind)?:/, '').replace(VUE_MODIFIERS, ''));
			if (!equals) {
				attributes.push({ name: cleanName });
				continue;
			}
			i += equals[0].length;
			const valueStart = text[i] as string;
			let value: string;
			let braced = false;
			if (valueStart === '"' || valueStart === "'") {
				const end = skipString(text, i);
				value = text.slice(i + 1, end - 1);
				i = end;
			} else if (valueStart === '{') {
				const end = skipBraces(text, i);
				value = text.slice(i + 1, end - 1);
				braced = true;
				i = end;
			} else {
				value = text.slice(i).match(/^[^\s>]+/)?.[0] ?? '';
				i += value.length;
			}
			if (name === 'v-bind') {
				attributes.push({ name: '...', expression: value });
				continue;
			}
			const bound = braced || name.startsWith(':') || name.startsWith('v-bind:');
			attributes.push(
				bound ? { name: cleanName, expression: value } : { name: cleanName, literal: value }
			);
		}
		const fence = fences.find((item) => item.start <= start.index && start.index < item.end);
		tags.push({
			name: start[1] as string,
			attributes,
			framework: (fence && FENCE_FRAMEWORKS[fence.lang]) || baseFramework,
			file: rel(file),
			where: `${rel(file)}:${lineAt(text, start.index)}`,
			start: start.index,
			end: i + 1,
			unclosed: !closed,
		});
	}
	return tags;
}

/** The DOM lower-cases attribute names, so S-BTN is s-btn. */
const normalizeName = (name: string) => (/^s-/i.test(name) ? name.toLowerCase() : name);

// =============================================================================
// EXPRESSIONS
// =============================================================================

/**
 * Mask quoted strings and anything inside (), [] or {} so operators can be found at the top
 * level of an expression. The result has the same length as `code`.
 */
export function maskNested(code: string): string {
	let masked = '';
	let depth = 0;
	for (let i = 0; i < code.length; i++) {
		const char = code[i] as string;
		if (char === '"' || char === "'" || char === '`') {
			const end = skipString(code, i);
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
export function splitTopLevel(code: string, separator: string): string[] {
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
export function splitTernary(
	code: string
): { condition: string; whenTrue: string; whenFalse: string } | { error: string } | null {
	const masked = maskNested(code);
	// A ternary `?`, not part of `??` or `?.`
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

/** `x as const`, `x satisfies T`, `x!` → `x` */
const stripTypeSyntax = (code: string) =>
	code
		.trim()
		.replace(/\s+(?:as|satisfies)\s+[\w.<>[\]|'" ]+$/, '')
		.replace(/!$/, '')
		.trim();

/**
 * The expression that starts at `start` and runs to the first `;`, `,` or closing bracket at
 * its own level, or a line break that doesn't continue it.
 */
function readExpression(code: string, start: number): string {
	let depth = 0;
	let i = start;
	for (; i < code.length; i++) {
		const char = code[i] as string;
		if (char === '"' || char === "'" || char === '`') {
			i = skipString(code, i) - 1;
		} else if ('([{'.includes(char)) {
			depth++;
		} else if (')]}'.includes(char)) {
			if (depth-- === 0) break;
		} else if (depth === 0 && (char === ';' || char === ',')) {
			break;
		} else if (depth === 0 && char === '\n') {
			const before = code.slice(start, i).trimEnd();
			const after = code.slice(i).trimStart();
			if (!/[?:|&+=(,[{.-]$/.test(before) && !/^[?:|&+.)\]}]/.test(after)) break;
		}
	}
	return code.slice(start, i);
}

const escapeName = (name: string) => name.replace(/\$/g, '\\$');

/** The code that scripts can see: Astro frontmatter, Vue <script>, a .tsx file. */
export interface Script {
	code: string;
	framework: Framework;
}

export function scriptOf(source: string, file: string): Script {
	return { code: stripTsComments(source), framework: frameworkOf(file) };
}

type Evaluation = { values: string[] } | { error: string };
const fail = (error: string) => ({ error });

/** `const name = …` (not let/var, which can be reassigned) */
export function constant(name: string, script: Script): string | { error: string } | null {
	const pattern = new RegExp(
		`\\b(const|let|var)\\s+${escapeName(name)}\\s*(?::[^=;]+)?=(?!=)`,
		'g'
	);
	const found = [...script.code.matchAll(pattern)];
	if (found.length === 0) return null;
	if (found.length > 1) return fail(`"${name}" is declared more than once`);
	const match = found[0] as RegExpMatchArray;
	if (match[1] !== 'const') return fail(`"${name}" is a ${match[1]}, which can change; use const`);
	return stripTypeSyntax(readExpression(script.code, (match.index as number) + match[0].length));
}

/** Is `name` also a callback parameter or a Vue v-for/slot variable somewhere? */
function shadowed(name: string, script: Script, source: string): boolean {
	const id = escapeName(name);
	const parameter = new RegExp(
		`(?:\\(\\s*(?:[\\w$]+\\s*(?::[^,)]+)?,\\s*)*${id}\\s*(?::[^,)]+)?(?:,[^)]*)?\\)\\s*(?::[^=]+)?=>|(?<![\\w$.])${id}\\s*=>|function\\s*[\\w$]*\\s*\\([^)]*(?<![\\w$])${id}(?![\\w$]))`
	);
	const vue = new RegExp(
		`v-for="[^"]*(?<![\\w$])${id}(?![\\w$])[^"]*\\s(?:in|of)\\s|#\\w+="[^"]*(?<![\\w$])${id}(?![\\w$])`
	);
	return parameter.test(script.code) || vue.test(source);
}

/** Members of interface/type bodies and defineProps<{…}>() that declare `name`. */
export function propDeclarations(
	name: string,
	script: Script
): { type: string; optional: boolean }[] {
	const found: { type: string; optional: boolean }[] = [];
	const bodyStarts = /\binterface\s+\w+[^{]*\{|\btype\s+\w+\s*=\s*\{|defineProps<\s*\{/g;
	for (const match of script.code.matchAll(bodyStarts)) {
		const open = (match.index as number) + match[0].length - 1;
		const body = script.code.slice(open + 1, skipBraces(script.code, open) - 1);
		const masked = maskNested(body);
		const member = new RegExp(
			`(?:^|[;,\\n])\\s*(?:readonly\\s+)?${escapeName(name)}(\\?)?\\s*:`,
			'g'
		);
		for (const found_ of masked.matchAll(member)) {
			const typeStart = (found_.index as number) + found_[0].length;
			const rest = masked.slice(typeStart);
			const next = rest.search(/[;,]|\n\s*(?:readonly\s+)?[A-Za-z_$][\w$]*\??\s*:/);
			const type = body.slice(typeStart, next < 0 ? body.length : typeStart + next).trim();
			found.push({ type, optional: found_[1] === '?' || /\bundefined\b/.test(type) });
		}
	}
	return found;
}

/** Default value expressions for prop `name`, from every place a default can be set. */
export function propDefaults(name: string, script: Script): string[] | { error: string } {
	const code = script.code;
	const id = escapeName(name);
	const defaults: string[] = [];
	// Destructuring: { variant = 'primary' } = Astro.props, ({ size = 'md' }) =>,
	// { class: className = '' }
	const pattern = new RegExp(`(?<=[{,]\\s*)${id}\\s*(?::\\s*[\\w$]+\\s*)?=(?![=>])\\s*`, 'g');
	for (const match of code.matchAll(pattern)) {
		defaults.push(stripTypeSyntax(readExpression(code, (match.index as number) + match[0].length)));
	}
	// Vue: withDefaults(defineProps<Props>(), { … } or a const)
	const objects: string[] = [];
	const withDefaults = code.match(/withDefaults\s*\(/);
	if (withDefaults) {
		const open = (withDefaults.index as number) + withDefaults[0].length - 1;
		// From the ( to its ) : readExpression stops at the first top-level comma otherwise
		const call = readExpression(code, open);
		const args = splitTopLevel(call.slice(1, call.lastIndexOf(')')), ',');
		let second = stripTypeSyntax(args[1] ?? '{}');
		if (/^[A-Za-z_$][\w$]*$/.test(second)) {
			const value = constant(second, script);
			if (value === null || typeof value !== 'string') {
				return fail(`can't follow withDefaults(…, ${second})`);
			}
			second = value;
		}
		if (!second.startsWith('{')) return fail(`can't follow withDefaults(…, ${second})`);
		objects.push(second);
	}
	// React: Component.defaultProps = { … }
	for (const match of code.matchAll(/\.defaultProps\s*=\s*/g)) {
		objects.push(readExpression(code, (match.index as number) + match[0].length));
	}
	for (const object of objects) {
		for (const entry of splitTopLevel(object.trim().slice(1, -1), ',')) {
			const [key, ...value] = splitTopLevel(entry, ':');
			if (key?.trim().replace(/^['"]|['"]$/g, '') !== name) continue;
			const expression = value.join(':').trim();
			// Vue factory defaults: () => 'md'
			defaults.push(stripTypeSyntax(expression.replace(/^\(\s*\)\s*=>\s*/, '')));
		}
	}
	return defaults;
}

export function propValues(name: string, script: Script): Evaluation {
	const declarations = propDeclarations(name, script);
	if (declarations.length === 0) return fail(`no type found for "${name}"`);
	const types = new Set(declarations.map((item) => item.type.replace(/\s+/g, ' ')));
	if (types.size > 1) return fail(`"${name}" is declared with different types`);
	const aliases = new Map([...attributeAliases, ...typeAliases(script.code)]);
	const union = resolveUnion((declarations[0] as { type: string }).type, aliases);
	if (union.free || union.lists.length > 0 || union.unresolved.length > 0) {
		return fail(`"${name}" is not typed as a union of string literals`);
	}
	const values = new Set([...union.values, ...union.markers]);
	if (declarations.some((item) => item.optional)) values.add(ABSENT);
	const defaults = propDefaults(name, script);
	if ('error' in defaults) return defaults;
	if (defaults.length > 0) {
		values.delete(ABSENT);
		for (const expression of defaults) {
			const result = expressionValues(expression, script, '', new Map([[name, []]]));
			if ('error' in result) return fail(`default of "${name}": ${result.error}`);
			for (const value of result.values) values.add(value);
		}
	}
	return { values: [...values] };
}

const IDENTIFIER = /^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)$/;
const COMPARISON =
	/^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)\s*(===|!==|==|!=)\s*(?:'([^']*)'|"([^"]*)")$/;

const isFalsy = (value: string) => value === FALSE || value === ABSENT || value === '';

/**
 * Every value a bound expression can produce: strings, TRUE, FALSE, ABSENT. Understands
 * literals, props (`variant`, `props.variant`), consts, `a ?? b`, `a || b`, `a && b`, `!a`,
 * comparisons and ternaries (narrowing `prop === 'value'` in each branch). Anything else is an
 * error rather than a guess. `source` is the whole file, for Vue v-for variables.
 */
export function expressionValues(
	expression: string,
	script: Script,
	source = '',
	narrowed = new Map<string, string[]>(),
	depth = 0
): Evaluation {
	const code = stripTypeSyntax(expression);
	if (depth > 20) return fail(`can't follow "${code}"`);
	const evaluate = (part: string, scope = narrowed) =>
		expressionValues(part, script, source, scope, depth + 1);
	const union = (...parts: Evaluation[]): Evaluation => {
		const failed = parts.find((part) => 'error' in part);
		if (failed) return failed;
		return { values: [...new Set(parts.flatMap((part) => ('values' in part ? part.values : [])))] };
	};

	const ternary = splitTernary(code);
	if (ternary && 'error' in ternary) return ternary;
	if (ternary) {
		const { condition, whenTrue, whenFalse } = ternary;
		const compare = condition.match(COMPARISON);
		// Any other condition: both branches can happen
		if (!compare) return union(evaluate(whenTrue), evaluate(whenFalse));
		const name = compare[1] as string;
		const literal = (compare[3] ?? compare[4]) as string;
		const all = narrowed.get(name) ?? evaluate(name);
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

	// Lowest precedence first: a || b && c is a || (b && c)
	for (const operator of ['||', '??', '&&']) {
		const operands = splitTopLevel(code, operator);
		if (operands.length < 2) continue;
		const last = operands.pop() as string;
		const left = evaluate(operands.join(operator));
		if ('error' in left) return left;
		const right = evaluate(last);
		if ('error' in right) return right;
		const keep =
			operator === '||'
				? (value: string) => !isFalsy(value)
				: operator === '??'
					? (value: string) => value !== ABSENT
					: isFalsy;
		const continues = left.values.some((value) => !keep(value));
		return {
			values: [...new Set([...left.values.filter(keep), ...(continues ? right.values : [])])],
		};
	}

	const masked = maskNested(code);
	if (masked.startsWith('(') && masked.indexOf(')') === masked.length - 1) {
		return evaluate(code.slice(1, -1));
	}
	if (/^!/.test(code) || /^[^=!<>]+(===|!==|==|!=|<=|>=|<|>)[^=]+$/.test(masked)) {
		return { values: [TRUE, FALSE] };
	}
	const literal = code.match(/^(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)$/);
	if (literal) return { values: [(literal[1] ?? literal[2] ?? literal[3]) as string] };
	if (/^-?\d+(\.\d+)?$/.test(code)) return { values: [code] };
	if (code === 'true') return { values: [TRUE] };
	if (code === 'false') return { values: [FALSE] };
	if (code === 'undefined' || code === 'null') return { values: [ABSENT] };
	const identifier = code.match(IDENTIFIER);
	if (identifier) {
		const name = identifier[1] as string;
		const known = narrowed.get(name);
		if (known) return { values: known };
		if (identifier[0] === name) {
			if (shadowed(name, script, source)) {
				return fail(`"${name}" is also a callback or loop variable, so it can't be followed`);
			}
			const value = constant(name, script);
			if (value !== null) return typeof value === 'string' ? evaluate(value) : value;
		}
		return propValues(name, script);
	}
	return fail(`can't follow the expression "${code}"`);
}

// =============================================================================
// CLASSES
// =============================================================================

export interface Classes {
	names: string[];
	error?: string;
}

const CLASS_ATTRIBUTES = new Set(['class', 'className', 'class:list']);
const shiftClasses = (text: string) => text.split(/\s+/).filter((name) => name.startsWith('s-'));

/** Is `name` the user's own classes, passed through: a class/className prop? */
function classProp(name: string, script: Script): boolean {
	const id = escapeName(name);
	if (name === 'className' || name === 'class') {
		// Destructured from props, possibly inherited from React's HTMLAttributes
		if (new RegExp(`[{,]\\s*${id}\\s*(?:=[^,}]*)?[,}]`).test(script.code)) return true;
	}
	// { class: className } (Astro)
	return new RegExp(`[{,]\\s*class(?:Name)?\\s*:\\s*${id}(?![\\w$])`).test(script.code);
}

/**
 * Is `...name` the rest of the props: { a, ...rest } = Astro.props, or a component's
 * ({ a, ...rest }, ref) => …? An object literal { ...local } is not.
 */
function isPropsRest(name: string, script: Script): boolean {
	const code = script.code;
	for (const match of code.matchAll(new RegExp(`\\.\\.\\.${escapeName(name)}\\s*\\}`, 'g'))) {
		const close = (match.index as number) + match[0].length - 1;
		let open = close;
		for (let depth = 0; open >= 0; open--) {
			if (code[open] === '}') depth++;
			else if (code[open] === '{' && --depth === 0) break;
		}
		if (open < 0) continue;
		const after = code.slice(close + 1);
		if (
			/^\s*(?::[^=;]+)?=\s*(?:Astro\.props|props|\$attrs|\$props|useAttrs\(\))(?![\w$.])/.test(
				after
			)
		) {
			return true;
		}
		const before = code.slice(0, open);
		if (!/\(\s*$/.test(before)) continue;
		let end = close + 1;
		for (let depth = 1; end < code.length && depth > 0; end++) {
			if (code[end] === '(') depth++;
			else if (code[end] === ')') depth--;
		}
		if (/^\s*(?::[^=;{]+)?=>/.test(code.slice(end)) || /function\s*[\w$]*\s*\(\s*$/.test(before)) {
			return true;
		}
	}
	return false;
}

/** Objects holding what the user passed: props, Astro.props, $attrs, useAttrs(), `...rest` of props */
function passthroughObjects(script: Script): Set<string> {
	const names = new Set(['props', 'Astro.props', '$attrs']);
	for (const match of script.code.matchAll(/\.\.\.([A-Za-z_$][\w$]*)\s*\}/g)) {
		if (isPropsRest(match[1] as string, script)) names.add(match[1] as string);
	}
	for (const match of script.code.matchAll(
		/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*useAttrs\(\)/g
	)) {
		names.add(match[1] as string);
	}
	return names;
}

/**
 * The s-* classes a bound class expression can produce. Understands strings, template
 * literals, `a ? b : c`, `a && b`, `a || b`, `a ?? b`, arrays, `{ 'class': condition }`
 * objects, consts, class helpers (cn, clsx) and the user's own class/className prop (a
 * pass-through, so none of ours). Anything else, and any class name built at runtime
 * (`s-p-${size}`), is an error.
 */
export function classesIn(code: string, script: Script, depth = 0): Classes {
	const expression = stripTypeSyntax(code);
	const failWith = (error: string): Classes => ({ names: [], error });
	if (depth > 20) return failWith(`can't follow "${expression}"`);
	const inner = (part: string) => classesIn(part, script, depth + 1);
	const merge = (parts: Classes[]): Classes =>
		parts.find((part) => part.error) ?? { names: parts.flatMap((part) => part.names) };
	if (['', 'undefined', 'null', 'true', 'false'].includes(expression)) return { names: [] };

	const ternary = splitTernary(expression);
	if (ternary && 'error' in ternary) return failWith(ternary.error);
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
	const call = expression.match(/^([A-Za-z_$][\w$]*)\s*\(/);
	if (call && CLASS_HELPERS.includes(call[1] as string) && masked.endsWith(')')) {
		const open = expression.indexOf('(');
		if (masked.indexOf(')', open) === masked.length - 1) {
			return merge(splitTopLevel(expression.slice(open + 1, -1), ',').map(inner));
		}
	}
	const quoted = expression.match(/^'([^']*)'$|^"([^"]*)"$/);
	if (quoted) return { names: shiftClasses((quoted[1] ?? quoted[2]) as string) };
	if (expression.startsWith('`') && skipString(expression, 0) === expression.length) {
		// Static text, with \0 where each ${…} goes; the ${…} parts are class expressions too
		let text = '';
		const parts: Classes[] = [];
		for (let i = 1; i < expression.length - 1; i++) {
			if (expression.startsWith('${', i)) {
				const end = skipBraces(expression, i + 1);
				parts.push(inner(expression.slice(i + 2, end - 1)));
				text += '\0';
				i = end - 1;
			} else {
				text += expression[i];
			}
		}
		const built = text.split(/\s+/).find((token) => /\0/.test(token) && token.includes('s-'));
		if (built) {
			return failWith(
				`"${built.replace(/\0/g, '…')}" is built at runtime; write the class names out`
			);
		}
		return merge([{ names: shiftClasses(text.replace(/\S*\0\S*/g, '')) }, ...parts]);
	}
	// rest.className, props.class, $attrs.class: the user's classes, read off what they passed
	const member = expression.match(/^((?:Astro\.)?[A-Za-z_$][\w$]*)\.(className|class)$/);
	if (member && passthroughObjects(script).has(member[1] as string)) return { names: [] };
	const identifier = expression.match(/^(?:(?:Astro\.)?props\.)?([A-Za-z_$][\w$]*)$/);
	if (identifier) {
		const name = identifier[1] as string;
		if (identifier[0] === name) {
			const value = constant(name, script);
			if (value !== null) return typeof value === 'string' ? inner(value) : failWith(value.error);
		}
		if (classProp(name, script)) {
			// The user's classes, but a default we ship is ours: { class: className = 's-p-4' }
			const defaults = propDefaults(name, script);
			const own = [
				...script.code.matchAll(
					new RegExp(
						`[{,]\\s*(?:class(?:Name)?\\s*:\\s*)?${escapeName(name)}\\s*=(?![=>])\\s*`,
						'g'
					)
				),
			].map((match) => readExpression(script.code, (match.index as number) + match[0].length));
			if ('error' in defaults) return failWith(defaults.error);
			return merge([...defaults, ...own].map(inner));
		}
	}
	return failWith(`can't follow "${expression}"`);
}

/** s-* utility classes in class="…", className="…", class={…}, :class="…", class:list={…} */
export function classesOf(attribute: MarkupAttribute, script: Script): Classes {
	if (!CLASS_ATTRIBUTES.has(attribute.name)) return { names: [] };
	if (attribute.expression === undefined) return { names: shiftClasses(attribute.literal ?? '') };
	const result = classesIn(attribute.expression, script);
	if (!result.error) return result;
	return {
		names: [],
		error: `can't check ${attribute.name}={${attribute.expression.trim()}}: ${result.error}`,
	};
}

// =============================================================================
// SPREADS
// =============================================================================

/** The name a computed key [expression] gives: a string, or a const holding one */
function keyName(expression: string, script: Script, depth = 0): string | null {
	const trimmed = stripTypeSyntax(expression.trim());
	const quoted = trimmed.match(/^(['"`])([^'"`$\\]*)\1$/);
	if (quoted) return quoted[2] as string;
	if (depth > 10 || !/^[A-Za-z_$][\w$]*$/.test(trimmed)) return null;
	const value = constant(trimmed, script);
	return typeof value === 'string' ? keyName(value, script, depth + 1) : null;
}

/**
 * The attributes a spread ({...attrs}, v-bind="attrs") sets. The user's own props passed
 * through set none of ours; an object literal, a const object or a choice between them
 * (cond ? {…} : {…}) is read; anything else is an error.
 */
export function spreadAttributes(
	code: string,
	script: Script,
	depth = 0
): { attributes: MarkupAttribute[] } | { error: string } {
	const expression = stripTypeSyntax(code);
	if (depth > 10) return fail(`can't follow the spread "${expression}"`);
	if (/^(?:Astro\.props|props|\$attrs|\$props|undefined|null)$/.test(expression)) {
		return { attributes: [] };
	}
	const branches = splitTernary(expression);
	if (branches && 'error' in branches) return fail(`can't follow the spread "${expression}"`);
	if (branches) {
		const whenTrue = spreadAttributes(branches.whenTrue, script, depth + 1);
		if ('error' in whenTrue) return whenTrue;
		const whenFalse = spreadAttributes(branches.whenFalse, script, depth + 1);
		if ('error' in whenFalse) return whenFalse;
		const valueIn = (list: MarkupAttribute[], name: string) =>
			[...list]
				.reverse()
				.find((item) => item.name === name)
				?.expression?.trim() ?? 'undefined';
		const names = new Set(
			[...whenTrue.attributes, ...whenFalse.attributes].map((item) => item.name)
		);
		return {
			attributes: [...names].map((name) => ({
				name,
				expression: `${branches.condition} ? ${valueIn(whenTrue.attributes, name)} : ${valueIn(whenFalse.attributes, name)}`,
			})),
		};
	}
	if (/^[A-Za-z_$][\w$]*$/.test(expression)) {
		const id = escapeName(expression);
		if (isPropsRest(expression, script)) return { attributes: [] };
		if (new RegExp(`\\b${id}\\s*=\\s*useAttrs\\(\\)`).test(script.code)) return { attributes: [] };
		const value = constant(expression, script);
		if (typeof value === 'string') return spreadAttributes(value, script, depth + 1);
		if (value) return value;
		return fail(`can't follow the spread "${expression}"`);
	}
	if (
		!expression.startsWith('{') ||
		maskNested(expression).indexOf('}') !== expression.length - 1
	) {
		return fail(`can't follow the spread "${expression}"`);
	}
	const attributes: MarkupAttribute[] = [];
	for (const entry of splitTopLevel(expression.slice(1, -1), ',')) {
		const trimmed = entry.trim();
		if (trimmed === '') continue;
		if (trimmed.startsWith('...')) {
			const nested = spreadAttributes(trimmed.slice(3), script, depth + 1);
			if ('error' in nested) return nested;
			attributes.push(...nested.attributes);
			continue;
		}
		const [rawKey = '', ...rest] = splitTopLevel(trimmed, ':');
		const key = rawKey.trim();
		const literal = key.startsWith('[') ? keyName(key.slice(1, -1), script) : key;
		if (literal === null) return fail(`can't follow the computed key ${key}`);
		const name = normalizeName(literal.replace(/^['"]|['"]$/g, ''));
		// Shorthand { variant } sets an attribute named variant
		attributes.push({ name, expression: rest.length > 0 ? rest.join(':') : key });
	}
	return { attributes };
}

// =============================================================================
// CHECKING A TAG
// =============================================================================

export interface CheckOptions {
	/** Apply KNOWN_MISSING_CLASSES (docs site only) */
	allowKnownMissing?: boolean;
	/** Counter-examples allowed in this file; each one used is recorded */
	counterExamples?: string[];
	usedCounterExamples?: Set<string>;
	/** Appended to messages, e.g. " in components/badge.css" */
	context?: string;
	/** Records each UNCHECKED_BINDINGS key used */
	usedUnchecked?: Set<string>;
}

function rendered(
	value: string,
	attribute: string,
	framework: Framework
): { value: string } | { error: string } {
	if (value === TRUE) {
		const how =
			framework === 'react' ? "React doesn't render it" : `it renders ${attribute}="true"`;
		return fail(`${attribute}={true}: ${how}; write ${attribute}="" (or cond ? '' : undefined)`);
	}
	if (value === FALSE) {
		const how =
			framework === 'react'
				? "React doesn't render it and warns"
				: `it renders ${attribute}="false", which still matches [${attribute}]`;
		return fail(`${attribute}={false}: ${how}; use undefined`);
	}
	return { value };
}

/** Problems with the s-* attributes and utility classes on one tag, checked against `scope`. */
export function tagProblems(
	tag: Tag,
	scope: CssApi,
	script: Script,
	source: string,
	options: CheckOptions = {}
): string[] {
	const problems: string[] = [];
	const context = options.context ?? '';
	const attributes: MarkupAttribute[] = [];
	const renderedValues = new Map<MarkupAttribute, string[]>();
	for (const attribute of tag.attributes) {
		if (attribute.name !== '...') {
			attributes.push(attribute);
			continue;
		}
		const spread = spreadAttributes(attribute.expression ?? '', script);
		if ('error' in spread) problems.push(`${tag.where}: ${spread.error}`);
		else attributes.push(...spread.attributes);
	}
	if (tag.unclosed && attributes.some((item) => /^s-|^class/.test(item.name))) {
		problems.push(`${tag.where}: <${tag.name}> is never closed, so it can't be checked`);
		return problems;
	}

	for (const attribute of attributes) {
		const classes = classesOf(attribute, script);
		if (classes.error) problems.push(`${tag.where}: ${classes.error}`);
		for (const name of classes.names) {
			const allowed = options.allowKnownMissing && KNOWN_MISSING_CLASSES.includes(name);
			if (!scope.classes.has(name) && !allowed) {
				problems.push(`${tag.where}: class ${name} is not defined in src/${context}`);
			}
		}
		if (!attribute.name.startsWith('s-')) continue;
		// A name built at runtime, e.g. `<element s-${component}>` in a CLI template string
		if (attribute.name.includes('$')) continue;
		const text =
			attribute.literal !== undefined ? `${attribute.name}="${attribute.literal}"` : attribute.name;
		if (options.counterExamples?.includes(text)) {
			options.usedCounterExamples?.add(text);
			continue;
		}
		const values = scope.attributes.get(attribute.name);
		if (!values) {
			problems.push(`${tag.where}: ${attribute.name} has no matching CSS${context}`);
			continue;
		}
		// Any text, e.g. s-tooltip={label}: only how true/false render matters
		const freeText = scope.freeText.has(attribute.name);
		let raw: string[];
		if (attribute.expression !== undefined && freeText) {
			const result = expressionValues(attribute.expression, script, source);
			if ('error' in result && !/^[\w$.]+$/.test(attribute.expression.trim())) {
				problems.push(
					`${tag.where}: can't check ${attribute.name}={${attribute.expression.trim()}}: ${result.error}`
				);
				continue;
			}
			// A plain variable it can't resolve is a text prop (a boolean one resolves)
			raw = 'error' in result ? [''] : result.values;
		} else if (attribute.expression !== undefined) {
			const key = `${tag.file} ${attribute.name}={${attribute.expression.trim()}}`;
			if (UNCHECKED_BINDINGS[key]) {
				options.usedUnchecked?.add(key);
				continue;
			}
			const result = expressionValues(attribute.expression, script, source);
			if ('error' in result) {
				problems.push(
					`${tag.where}: can't check ${attribute.name}={${attribute.expression.trim()}}: ${result.error}`
				);
				continue;
			}
			raw = result.values;
		} else {
			// A bare attribute is `true` in JSX
			raw = [attribute.literal ?? (tag.framework === 'react' ? TRUE : '')];
		}
		const bound = attribute.expression !== undefined;
		const renders: string[] = [];
		renderedValues.set(attribute, renders);
		for (const item of raw) {
			const outcome = rendered(item, attribute.name, tag.framework);
			if ('error' in outcome) {
				problems.push(`${tag.where}: ${outcome.error}`);
				continue;
			}
			renders.push(outcome.value);
			const problem = valueOrPresenceProblem(
				attribute.name,
				outcome.value,
				scope,
				values,
				tag.name
			);
			if (problem) {
				const prefix = bound ? `can be ${showValue(item)}: ` : '';
				problems.push(`${tag.where}: ${prefix}${problem}${context}`);
			}
		}
	}
	// [s-badge][s-pill] styles s-pill only next to s-badge
	const present = new Set(attributes.map((attribute) => attribute.name));
	const companionKeys = new Set<string>();
	for (const attribute of attributes) {
		if (!attribute.name.startsWith('s-')) continue;
		const values =
			attribute.expression === undefined
				? [attribute.literal ?? '']
				: (renderedValues.get(attribute) ?? []);
		for (const value of values) {
			if (value === ABSENT || isMarker(value)) continue;
			const keys =
				value === ''
					? [attribute.name]
					: [value, ...value.split(/\s+/)].map((part) => `${attribute.name}=${part}`);
			const key = keys.find((item) => scope.standalone.has(item) || scope.companions.has(item));
			if (key && !scope.standalone.has(key)) companionKeys.add(key);
		}
	}
	for (const key of companionKeys) {
		const needed = [...(scope.companions.get(key) ?? [])];
		if (!needed.some((names) => names.split(' ').every((name) => present.has(name)))) {
			problems.push(
				`${tag.where}: ${key.replace(/=(.*)/, '="$1"')} is only styled together with ${needed
					.map((names) =>
						names
							.split(' ')
							.map((name) => `[${name}]`)
							.join('')
					)
					.join(' or ')}${context}`
			);
		}
	}
	return problems;
}

function valueOrPresenceProblem(
	attribute: string,
	value: string,
	scope: CssApi,
	values: AttributeValues,
	tag: string
): string | null {
	if (value === ABSENT) return null;
	if (isMarker(value)) return `${attribute} can't be ${showValue(value)}`;
	if (value === '') {
		if (!values.bare) {
			return `${attribute} needs a value (no [${attribute}] selector styles it on its own)`;
		}
		return elementProblem(attribute, '', tag, values);
	}
	if (scope.freeText.has(attribute)) return elementProblem(attribute, '', tag, values);
	return valueProblem(attribute, value, values) ?? elementProblem(attribute, value, tag, values);
}
