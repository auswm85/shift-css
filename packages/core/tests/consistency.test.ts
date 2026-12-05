/**
 * Shift CSS - Consistency Tests
 *
 * The CSS in src/ is the source of truth. A component or attribute is described
 * in several other places that must agree with it:
 *
 *   package.json exports · src/index.css · registry/registry.json
 *   types/attributes.d.ts · templates/{astro,react,vue} · docs pages · READMEs
 *
 * Each failure names the file to update. Run with: bun test tests/consistency.test.ts
 */

import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(CORE, '../..');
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
// HELPERS
// =============================================================================

const read = (path: string) => readFileSync(path, 'utf8');
const rel = (path: string) => relative(REPO, path);
const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [path];
	});
const cssFilesIn = (dir: string) =>
	readdirSync(join(CORE, 'src', dir))
		.filter((file) => file.endsWith('.css'))
		.map((file) => file.slice(0, -'.css'.length))
		.sort();
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

interface AttributeValues {
	/** Values matched as the whole attribute: [s-flex="col"] */
	exact: Set<string>;
	/** Values matched as one space-separated token: [s-hide-on~="sm"] */
	tokens: Set<string>;
}

interface CssApi {
	attributes: Map<string, AttributeValues>;
	classes: Set<string>;
}

const allValues = (values: AttributeValues) => new Set([...values.exact, ...values.tokens]);

function parseCss(files: string[]): CssApi {
	const attributes = new Map<string, AttributeValues>();
	const classes = new Set<string>();
	for (const file of files) {
		const css = stripComments(read(file));
		const selector = /\[(s-(?:[a-z0-9-]|\\:)+)(?:(~?)=["']?([^"'\]]+)["']?)?\]/g;
		for (const match of css.matchAll(selector)) {
			const name = (match[1] as string).replace(/\\:/g, ':');
			const values = attributes.get(name) ?? { exact: new Set(), tokens: new Set() };
			if (match[3]) (match[2] ? values.tokens : values.exact).add(match[3]);
			attributes.set(name, values);
		}
		for (const match of css.matchAll(/\.(s-(?:[a-z0-9_-]|\\.)+)/g)) {
			classes.add((match[1] as string).replace(/\\(.)/g, '$1'));
		}
	}
	return { attributes, classes };
}

const srcCss = walk(join(CORE, 'src')).filter((file) => file.endsWith('.css'));
const api = parseCss(srcCss);
const components = cssFilesIn('components');
const utils = cssFilesIn('utils');

/** ShiftAttributes keys → allowed literal values (null = free text). */
function parseTypes(): Map<string, string[] | null> {
	const dts = read(join(CORE, 'types/attributes.d.ts'));
	const aliases = new Map<string, string[]>();
	for (const match of dts.matchAll(/export type (\w+) =([^;]+);/g)) {
		aliases.set(
			match[1] as string,
			(match[2] as string).split('|').map((part) => part.trim())
		);
	}
	const resolve = (part: string): string[] => {
		if (part.startsWith("'")) return part === "''" ? [] : [part.slice(1, -1)];
		return (aliases.get(part) ?? []).flatMap(resolve);
	};
	const result = new Map<string, string[] | null>();
	for (const match of dts.matchAll(/'(s-[a-z0-9:-]+)'\?: ([^;]+);/g)) {
		const parts = (match[2] as string).split('|').map((part) => part.trim());
		result.set(match[1] as string, parts.includes('string') ? null : parts.flatMap(resolve));
	}
	return result;
}

interface Usage {
	kind: 'attribute' | 'value' | 'class';
	/** Class or attribute name */
	name: string;
	/** Literal attribute value, for kind 'value' */
	value?: string;
	where: string;
}

/** Find s-* attributes, literal values and classes written in HTML-like markup. */
function findUsages(file: string): Usage[] {
	const source = read(file);
	const usages: Usage[] = [];
	for (const tag of source.matchAll(/<[a-zA-Z][\w.-]*\s[^<>]*?>/g)) {
		const where = `${rel(file)}:${source.slice(0, tag.index).split('\n').length}`;
		const attrs = /\s(:?[\w:.@-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\{[^}]*\})|[^\s>]+))?/g;
		for (const match of (tag[0] as string).matchAll(attrs)) {
			const raw = match[1] as string;
			const literal = match[2] ?? match[3];
			if ((raw === 'class' || raw === 'className') && literal) {
				for (const name of literal.split(/\s+/)) {
					if (name.startsWith('s-')) usages.push({ kind: 'class', name, where });
				}
				continue;
			}
			const bound = raw.startsWith(':') || match[4] !== undefined;
			const name = raw.replace(/^:/, '');
			if (!name.startsWith('s-')) continue;
			usages.push({ kind: 'attribute', name, where });
			if (!bound && literal) usages.push({ kind: 'value', name, value: literal.trim(), where });
		}
	}
	return usages;
}

// =============================================================================
// TESTS
// =============================================================================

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
			.filter((key) => !existsSync(join(CORE, 'src', `${key.slice(2)}.css`)))
			.map((key) => `package.json exports: remove "${key}" (no src/${key.slice(2)}.css)`);
		expect(stale).toEqual([]);
	});
});

test('src/index.css imports every component and util into the right layer', () => {
	// Comments stripped so a commented-out @import does not count
	const index = stripComments(read(join(CORE, 'src/index.css')));
	const imports = new Set(
		[...index.matchAll(/@import\s+"([^"]+)"\s+layer\(([\w.]+)\)/g)].map(
			(match) => `${match[1]} ${match[2]}`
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
	const registry = JSON.parse(read(join(CORE, 'registry/registry.json')));
	const entries: Record<
		string,
		{ files: { css: string }; attributes: string[]; registryDependencies: string[] }
	> = registry.components;
	const templates: Record<string, Record<string, string>> = registry.templates;

	test('has an entry for each component, and only those', () => {
		expect(Object.keys(entries).sort()).toEqual(components);
		expect(Object.keys(templates).sort()).toEqual(components);
	});

	test('file and template paths exist', () => {
		const missing = [
			...Object.values(entries).map((entry) => join('src', entry.files.css)),
			...Object.values(templates).flatMap((set) => Object.values(set)),
		].filter((path) => !existsSync(join(CORE, path)));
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

	test('listed attributes match the ones each component CSS uses', () => {
		const problems: string[] = [];
		const cssOf = (entry: { files: { css: string } }) =>
			parseCss([join(CORE, 'src', entry.files.css)]).attributes;
		for (const [name, entry] of Object.entries(entries)) {
			const deps = entry.registryDependencies.flatMap((dep) =>
				entries[dep] ? [entries[dep]] : []
			);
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

describe('types/attributes.d.ts', () => {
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

	test('value unions match the values the CSS styles', () => {
		const problems: string[] = [];
		for (const [name, values] of api.attributes) {
			const cssValues = allValues(values);
			const typed = types.get(name);
			if (typed === undefined || typed === null) continue;
			const defaults = DEFAULT_VALUES[name] ?? [];
			for (const value of cssValues) {
				if (!typed.includes(value)) problems.push(`'${name}': add '${value}' to its type`);
			}
			for (const value of typed) {
				if (!cssValues.has(value) && !defaults.includes(value)) {
					problems.push(`'${name}': '${value}' has no CSS; remove it from the type`);
				}
			}
		}
		expect(problems).toEqual([]);
	});
});

test('template props bound to s-* attributes only offer values their component styles', () => {
	// Catches e.g. a Vue/Astro `variant?: 'info'` bound with :s-badge="variant". Values are
	// checked against the template's own component CSS, its registryDependencies and the
	// utility CSS (which applies to any element), so a size only button.css defines does not
	// pass for a modal. React templates are also typechecked; Vue and Astro templates are not.
	const registry = JSON.parse(read(join(CORE, 'registry/registry.json')));
	const entries: Record<string, { files: { css: string }; registryDependencies: string[] }> =
		registry.components;
	const templates: Record<string, Record<string, string>> = registry.templates;
	const utilityCss = srcCss.filter((file) => !file.includes('/components/'));
	const binding = /(?::(s-[a-z-]+)="([A-Za-z_$][\w$]*)"|\s(s-[a-z-]+)=\{([A-Za-z_$][\w$]*)\})/g;
	const problems: string[] = [];

	for (const [component, set] of Object.entries(templates)) {
		const entry = entries[component];
		if (!entry) continue; // reported by the registry tests
		const componentCss = [entry, ...entry.registryDependencies.map((dep) => entries[dep])]
			.filter((item) => item !== undefined)
			.map((item) => join(CORE, 'src', item.files.css));
		const scope = parseCss([...componentCss, ...utilityCss]).attributes;

		for (const path of Object.values(set)) {
			const file = join(CORE, path);
			if (!existsSync(file)) continue; // reported by the registry tests
			const source = read(file);
			for (const match of source.matchAll(binding)) {
				const attribute = (match[1] ?? match[3]) as string;
				const prop = (match[2] ?? match[4]) as string;
				const values = scope.get(attribute);
				if (!values) {
					problems.push(
						`${path}: ${attribute} has no effect; ${entry.files.css} does not style it`
					);
					continue;
				}
				if (allValues(values).size === 0) continue; // presence-only or free text
				const declaration = source.match(new RegExp(`\\b${prop}\\??:\\s*([^;]+);`));
				if (!declaration) {
					problems.push(`${path}: no type found for prop "${prop}" bound to ${attribute}`);
					continue;
				}
				const offered = [...(declaration[1] as string).matchAll(/'([^']*)'/g)].map(
					(literal) => literal[1] as string
				);
				const allowed = new Set([...allValues(values), ...(DEFAULT_VALUES[attribute] ?? [])]);
				for (const value of offered.filter((value) => !allowed.has(value))) {
					problems.push(
						`${path}: prop "${prop}" offers '${value}', but ${entry.files.css} has no ${attribute}="${value}"`
					);
				}
			}
		}
	}
	expect(problems).toEqual([]);
});

describe('docs', () => {
	test('every component has a docs page', () => {
		const missing = components
			.filter((name) => !existsSync(join(DOCS, 'content/docs/components', `${name}.mdx`)))
			.map((name) => `apps/docs/src/content/docs/components/${name}.mdx`);
		expect(missing).toEqual([]);
	});
});

describe('attributes and classes used in templates, docs and READMEs exist', () => {
	const files = [
		...walk(join(CORE, 'templates')),
		...walk(join(CORE, 'tests/e2e/fixtures')),
		...walk(DOCS).filter((file) => /\.(mdx|astro)$/.test(file)),
		join(REPO, 'README.md'),
		join(CORE, 'README.md'),
	];
	const usages = files.flatMap(findUsages);

	const unknown = (usage: Usage): boolean => {
		if (usage.kind === 'class') return !api.classes.has(usage.name);
		if (usage.kind === 'attribute') return !api.attributes.has(usage.name);
		const values = api.attributes.get(usage.name);
		const value = usage.value ?? '';
		// Presence-only and free-text attributes (e.g. s-tooltip) accept any value
		if (!values || allValues(values).size === 0) return false;
		if (values.exact.has(value) || (DEFAULT_VALUES[usage.name] ?? []).includes(value)) return false;
		// Space-separated lists only work when every token has a ~= selector
		const tokens = value.split(/\s+/);
		if (tokens.length > 1 && SINGLE_TOKEN_ATTRIBUTES.includes(usage.name)) return true;
		return !(values.tokens.size > 0 && tokens.every((token) => values.tokens.has(token)));
	};

	test('no unknown attributes or values', () => {
		const problems = usages
			.filter((usage) => usage.kind !== 'class' && unknown(usage))
			.map((usage) => {
				const what = usage.kind === 'value' ? `${usage.name}="${usage.value}"` : usage.name;
				return `${usage.where}: ${what} has no matching CSS`;
			});
		expect(problems).toEqual([]);
	});

	test('no unknown utility classes', () => {
		const problems = usages
			.filter((usage) => usage.kind === 'class' && unknown(usage))
			.filter((usage) => !KNOWN_MISSING_CLASSES.includes(usage.name))
			.map((usage) => `${usage.where}: class ${usage.name} is not defined in src/`);
		expect(problems).toEqual([]);
	});

	test('KNOWN_MISSING_CLASSES has no fixed entries', () => {
		const stillMissing = new Set(
			usages.filter((usage) => usage.kind === 'class' && unknown(usage)).map((usage) => usage.name)
		);
		const fixed = KNOWN_MISSING_CLASSES.filter((name) => !stillMissing.has(name)).map(
			(name) => `remove '${name}' from KNOWN_MISSING_CLASSES`
		);
		expect(fixed).toEqual([]);
	});
});
