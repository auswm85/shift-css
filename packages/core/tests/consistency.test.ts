/**
 * Shift CSS - Consistency Tests
 *
 * The CSS in src/ is the source of truth. Everything that describes it must agree with it:
 *
 *   package.json (exports, files) · src/index.css · registry/registry.json
 *   types/*.d.ts · templates/{astro,react,vue} · docs site and navigation · READMEs
 *   AGENTS.md · CONTRIBUTING.md · e2e fixtures and specs · CLI source and README
 *
 * Each failure names the file to update. Anything these checks cannot parse is reported as a
 * failure rather than skipped. The readers live in tests/consistency/, and the hand-maintained
 * exception lists in tests/consistency/lists.ts. Run with: bun test tests/consistency.test.ts
 */

import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { Glob } from 'bun';
import { generateTokensCSS } from '../scripts/generate-colors.ts';
import { isLayerBlock } from '../scripts/layers.ts';
import {
	ATTRIBUTE_SELECTOR,
	allValues,
	api,
	componentCss,
	components,
	nestedFolders,
	parseCss,
	parseCssSources,
	sharedCss,
	srcCss,
	unescapeAttribute,
	utils,
	valueProblem,
} from './consistency/css.ts';
import {
	CORE,
	DOCS,
	existsExact,
	filesRead,
	lineAt,
	REPO,
	read,
	rel,
	SRC,
	skipBraces,
	stripComments,
	stripTsComments,
	walk,
} from './consistency/files.ts';
import {
	COUNTER_EXAMPLES,
	DEFAULT_VALUES,
	KNOWN_MISSING_CLASSES,
	LAYERS,
	SINGLE_TOKEN_ATTRIBUTES,
	UNCHECKED_BINDINGS,
	UTILITY_DOCS_PAGES,
} from './consistency/lists.ts';
import {
	classesIn,
	classesOf,
	constant,
	expressionValues,
	fencesOf,
	findTags,
	frameworkOf,
	prepare,
	propDeclarations,
	propDefaults,
	propValues,
	type Script,
	scriptOf,
	splitTopLevel,
	spreadAttributes,
	type Tag,
	tagProblems,
} from './consistency/markup.ts';
import {
	componentsOn,
	dependencyClosure,
	entries,
	type RegistryEntry,
	registry,
	registryPath,
	scopeOf,
	templates,
} from './consistency/registry.ts';
import {
	ABSENT,
	attributeAliases,
	attributesDts,
	declaredTypes,
	FALSE,
	isMarker,
	parseShiftAttributes,
	resolveUnion,
	showValue,
	TRUE,
	typeAliases,
} from './consistency/typing.ts';

// =============================================================================
// THE FILES THAT DESCRIBE THE CSS
// =============================================================================

const pkg = JSON.parse(read(join(CORE, 'package.json')));

/** Docs, READMEs, fixtures, e2e specs and the CLI: everything but the templates */
const docFiles = [
	...walk(join(CORE, 'tests/e2e')).filter((file) => /\.(html|ts)$/.test(file)),
	...walk(DOCS).filter((file) => /\.(mdx|md|astro|ts|css)$/.test(file)),
	...walk(join(REPO, 'packages/cli/src')).filter((file) => file.endsWith('.ts')),
	join(REPO, 'packages/cli/README.md'),
	join(REPO, 'README.md'),
	join(REPO, 'AGENTS.md'),
	join(REPO, 'CONTRIBUTING.md'),
	join(CORE, 'README.md'),
];
const templateFiles = Object.values(templates)
	.flatMap((set) => Object.values(set))
	.map((path) => join(CORE, path))
	.filter((file) => existsSync(file));

interface Document {
	file: string;
	source: string;
	/** Comments blanked, entities decoded */
	text: string;
	script: Script;
	tags: Tag[];
}

const documentOf = (source: string, file: string): Document => {
	const text = prepare(source, file);
	return { file, source, text, script: scriptOf(source, file), tags: findTags(text, file) };
};
const load = (file: string): Document => documentOf(read(file), file);
const docs = docFiles.map(load);
const templateDocs = templateFiles.map(load);
const everything = [...docs, ...templateDocs];

/** Files whose code is the docs site itself (not text shown to readers) */
const isSiteCode = (file: string) =>
	file.startsWith(DOCS) && !/\.(mdx|md)$/.test(file) && !file.includes(`${sep}content${sep}`);

// =============================================================================
// THE READERS
// =============================================================================

test('the binding readers handle the forms they claim to', () => {
	const source = `interface Props { variant?: 'primary' | 'accent'; loading?: boolean; class?: string; label?: string; }
const { variant = 'primary', loading, class: className, label } = Astro.props;
const extra = 's-p-4';
const level = variant ?? 'accent';`;
	const script = scriptOf(source, 'x.astro');
	const values = (code: string) => {
		const result = expressionValues(code, script);
		return 'error' in result ? result : [...new Set(result.values)].sort();
	};
	const classes = (code: string) => {
		const result = classesIn(code, script);
		return result.error ? result : [...new Set(result.names)].sort();
	};
	expect(values('variant')).toEqual(['accent', 'primary']);
	expect(values("variant === 'accent' ? variant ?? 'primary' : undefined")).toEqual([
		ABSENT,
		'accent',
	]);
	expect(values("variant !== 'accent' ? variant : 'accent'")).toEqual(['accent', 'primary']);
	expect(values("variant ?? 'x' ? 'primary' : 'accent'")).toEqual(['accent', 'primary']);
	expect(values('level')).toEqual(['accent', 'primary']);
	expect(values('loading')).toEqual([ABSENT, FALSE, TRUE].sort());
	expect(values('loading || undefined')).toEqual([ABSENT, TRUE].sort());
	expect(values("loading ? '' : undefined")).toEqual(['', ABSENT].sort());
	expect(values("loading && 'primary'")).toEqual([ABSENT, FALSE, 'primary'].sort());
	expect(values('nope')).toHaveProperty('error');
	expect(classes("active ? className ?? '' : ''")).toEqual([]);
	expect(classes("active ? extra ?? '' : 's-m-2'")).toEqual(['s-m-2', 's-p-4']);
	expect(classes(`[className, { 's-gap-2': active }, \`s-m-2 \${extra}\`]`)).toEqual([
		's-gap-2',
		's-m-2',
		's-p-4',
	]);
	expect(classes("cn('s-p-4', className)")).toEqual(['s-p-4']);
	expect(classes(`\`s-p-\${size}\``)).toHaveProperty('error');
	expect(classes('format(className)')).toHaveProperty('error');
	expect(classes('label')).toHaveProperty('error');
	expect(classes('nope')).toHaveProperty('error');
});

test("only the props' own rest is a pass-through, and computed keys are resolved", () => {
	const script = scriptOf(
		`import { forwardRef } from 'react';
const local = { className: 's-nope' };
const copy = { ...local };
const key = 's-tooltip-text';
export const X = forwardRef(({ size, ...rest }: Props, ref) => null);`,
		'x.tsx'
	);
	expect(classesIn('rest.className', script)).toEqual({ names: [] });
	expect(classesIn('local.className', script)).toHaveProperty('error');
	expect(spreadAttributes('rest', script)).toEqual({ attributes: [] });
	expect(spreadAttributes('copy', script)).toEqual({
		attributes: [{ name: 'className', expression: " 's-nope'" }],
	});
	const names = (code: string) => {
		const result = spreadAttributes(code, script);
		return 'error' in result ? result : result.attributes.map((item) => item.name);
	};
	expect(names("{[key]: 'Save'}")).toEqual(['s-tooltip-text']);
	expect(names("{['s-tooltip']: 'Save'}")).toEqual(['s-tooltip']);
	expect(names("{[name]: 'Save'}")).toHaveProperty('error');
	expect(names(`{[\`s-\${part}\`]: 'Save'}`)).toHaveProperty('error');

	expect(spreadAttributes("on ? { 's-block': '' } : {}", script)).toEqual({
		attributes: [{ name: 's-block', expression: "on ? '' : undefined" }],
	});
	expect(spreadAttributes('on ? { value: a } : undefined', script)).toEqual({
		attributes: [{ name: 'value', expression: 'on ? a : undefined' }],
	});
	expect(spreadAttributes('on ? { value: a } : local', script)).toEqual({
		attributes: [
			{ name: 'value', expression: 'on ? a : undefined' },
			{ name: 'className', expression: "on ? undefined : 's-nope'" },
		],
	});
	expect(names('on ? { value: a } : unknown')).toHaveProperty('error');
});

test('template checks see the attributes a spread sets', () => {
	const doc = documentOf(
		`const attrs = { 's-card': '' };
export const Card = () => <article {...attrs} {...{ 's-size': 'sm' }} {...unknown} />;`,
		'x.tsx'
	);
	const [tag] = codeTags(doc);
	expect(tag?.attributes.map((attribute) => attribute.name)).toEqual(['s-card', 's-size', '...']);
});

test('the readers handle Vue defaults, framework rendering, @function and MDX comments', () => {
	const vue = scriptOf(
		`<script setup lang="ts">
interface Props { variant?: 'primary' | 'accent'; block?: boolean }
withDefaults(defineProps<Props>(), { variant: 'accent', block: false });
</script>`,
		'x.vue'
	);
	expect(propDefaults('variant', vue)).toEqual(["'accent'"]);
	expect(propValues('variant', vue)).toEqual({ values: ['primary', 'accent'] });

	// true/false: React drops both; Vue and Astro render them as "true"/"false" strings
	const scope = parseCssSources([{ file: 'x.css', source: '[s-block] {}' }]);
	const problemsIn = (markup: string, file: string) =>
		findTags(prepare(markup, file), file).flatMap((tag) =>
			tagProblems(tag, scope, scriptOf(markup, file), markup)
		);
	expect(problemsIn('<b s-block>x</b>', 'x.tsx')).toHaveLength(1);
	expect(problemsIn('<b s-block="">x</b>', 'x.tsx')).toEqual([]);
	expect(
		problemsIn("const on = true as boolean;\n<b s-block={on ? '' : undefined} />", 'x.tsx')
	).toEqual([]);
	expect(problemsIn('<b s-block>x</b>', 'x.astro')).toEqual([]);
	expect(problemsIn('<b :s-block="false">x</b>', 'x.vue')).toHaveLength(1);
	expect(problemsIn('<b :s-block="true">x</b>', 'x.vue')).toHaveLength(1);
	expect(problemsIn('<b s-block>x</b>', 'x.vue')).toEqual([]);
	expect(problemsIn('<b s-block={true}>x</b>', 'x.astro')).toHaveLength(1);
	expect(problemsIn('<b s-block={false}>x</b>', 'x.astro')).toHaveLength(1);
	expect(problemsIn("<b s-block={on ? '' : undefined}>x</b>", 'x.astro')).toEqual([]);

	const badge = parseCssSources([
		{
			file: 'b.css',
			source: '[s-badge] {}\n[s-badge][s-pill] {}\n[s-tip] { content: attr(s-tip); }',
		},
	]);
	const badgeProblems = (markup: string) =>
		findTags(prepare(markup, 'x.tsx'), 'x.tsx').flatMap((tag) =>
			tagProblems(tag, badge, scriptOf(markup, 'x.tsx'), markup)
		);
	const pill = 'const on = true as boolean;\n';
	expect(badgeProblems(`${pill}<i s-pill={on ? '' : undefined} />`)).toHaveLength(1);
	expect(badgeProblems(`${pill}<i s-badge="" s-pill={on ? '' : undefined} />`)).toEqual([]);
	expect(badgeProblems('<i s-tip={text} />')).toEqual([]);
	expect(badgeProblems('<i s-tip={format(text)} />')).toHaveLength(1);

	const functions = parseCssSources([
		{
			file: 'f.css',
			source: '@function --s-x(--color) { result: var(--color); }\n.a { color: var(--color); }',
		},
	]);
	expect(functions.properties.has('--s-x')).toBe(true);
	expect(functions.varUses.map((use) => use.name)).toEqual(['--color']);

	// {/* … */} is an MDX comment; `{ /* a */ … /* b */ }` in a CSS fence is not one
	const mdx = '{/* <b s-nope> */}\n```css\n[s-btn] { /* a */\n  --_x: 1; /* b */\n}\n```';
	const prepared = prepare(mdx, 'x.mdx');
	expect(prepared).not.toContain('s-nope');
	expect(prepared).toContain('--_x: 1;');
});

test('the CSS uses only attribute selectors these checks understand', () => {
	// Anything else (^=, *=, |=, case flags) would be silently missed by every check below
	expect(api.unsupported).toEqual([]);
});

// =============================================================================
// PACKAGE, BUILD AND ENTRY POINT
// =============================================================================

/** The base modules build.ts builds besides components and utils: { name, path } */
const buildScript = read(join(CORE, 'scripts/build.ts'));
const baseModules = [
	...buildScript.matchAll(/\{\s*name:\s*'([\w-]+)',\s*path:\s*'([\w/.-]+)'\s*\}/g),
].map((match) => ({ name: match[1] as string, path: match[2] as string }));

const buildOutputs = new Set([
	'dist/shift.css',
	'dist/shift.min.css',
	...baseModules.map((module) => `dist/${module.name}.css`),
	...components.map((name) => `dist/components/${name}.css`),
	...utils.map((name) => `dist/utils/${name}.css`),
]);

/** Is this package path published (in `files`) and present after a build? */
const published = (path: string) => {
	const clean = path.replace(/^\.\//, '');
	// npm always publishes package.json
	const listed =
		clean === 'package.json' ||
		(pkg.files as string[]).some((entry) => clean === entry || clean.startsWith(`${entry}/`));
	return listed && (buildOutputs.has(clean) || existsExact(join(CORE, clean)));
};

describe('package.json', () => {
	test('exports exactly the entry points the package has', () => {
		const typeFiles = readdirSync(join(CORE, 'types')).filter((file) => file.endsWith('.d.ts'));
		const expected: Record<string, unknown> = {
			'.': { style: './dist/shift.css', default: './dist/shift.css' },
			'./min': './dist/shift.min.css',
			...Object.fromEntries(baseModules.map(({ name }) => [`./${name}`, `./dist/${name}.css`])),
			...Object.fromEntries(
				components.map((name) => [`./components/${name}`, `./dist/components/${name}.css`])
			),
			...Object.fromEntries(utils.map((name) => [`./utils/${name}`, `./dist/utils/${name}.css`])),
			...Object.fromEntries(
				typeFiles.map((file) => {
					const name = file.slice(0, -'.d.ts'.length);
					return [name === 'index' ? './types' : `./types/${name}`, `./types/${file}`];
				})
			),
			'./registry': './registry/registry.json',
			'./package.json': './package.json',
		};
		const actual: Record<string, unknown> = pkg.exports;
		const problems = [
			...Object.keys(expected)
				.filter((key) => JSON.stringify(actual[key]) !== JSON.stringify(expected[key]))
				.map((key) => `exports["${key}"] should be ${JSON.stringify(expected[key])}`),
			...Object.keys(actual)
				.filter((key) => !(key in expected))
				.map((key) => `exports["${key}"] is not an entry point the package has; remove it`),
		];
		expect(problems).toEqual([]);
	});

	test('every dist file puts its rules in the layer index.css gives them', () => {
		// @import "@shift-css/core/components/button" must lose to user CSS, as the full bundle does
		const dist = join(CORE, 'dist');
		expect(existsSync(dist), 'run bun run build first').toBe(true);
		const order = `@layer ${LAYERS.join(', ')};`;
		const layerOf = (path: string) =>
			read(join(SRC, 'index.css')).match(
				new RegExp(`@import\\s+"\\./${path.replace('.', '\\.')}"\\s+layer\\(([\\w.]+)\\)`)
			)?.[1];
		const problems: string[] = [];
		for (const [source, built] of [
			['base/reset.css', 'reset.css'],
			['tokens/tokens.css', 'tokens.css'],
			...components.map((name) => [`components/${name}.css`, `components/${name}.css`]),
			...utils.map((name) => [`utils/${name}.css`, `utils/${name}.css`]),
		] as [string, string][]) {
			const layer = layerOf(source);
			const code = existsSync(join(dist, built)) ? read(join(dist, built)) : '';
			if (!layer) problems.push(`src/index.css doesn't import ${source} into a layer`);
			else if (!code.startsWith(`${order}\n\n`) || !isLayerBlock(code.slice(order.length), layer)) {
				problems.push(
					`dist/${built}: should declare the layer order, then put its rules in @layer ${layer}`
				);
			}
		}
		expect(problems).toEqual([]);
	});

	test('the build sees a file that is already one layer block, however it is spaced', () => {
		expect(isLayerBlock('@layer shift.core {\n  a { b: c; }\n}\n', 'shift.core')).toBe(true);
		expect(isLayerBlock('@layer shift.core{a{b:c}}', 'shift.core')).toBe(true);
		expect(isLayerBlock('@layer shift.core { a { content: "}"; } /* } */ }', 'shift.core')).toBe(
			true
		);
		expect(isLayerBlock('@layer shift.core { a { b: c; } }\nd { e: f; }', 'shift.core')).toBe(
			false
		);
		expect(isLayerBlock('@layer shift.coreX { a { b: c; } }', 'shift.core')).toBe(false);
		expect(isLayerBlock('a { b: c; }', 'shift.core')).toBe(false);
	});

	test('main, types and files match the exports', () => {
		const problems: string[] = [];
		if (pkg.main !== pkg.exports['.']?.default) problems.push('main should match exports["."]');
		if (pkg.types !== pkg.exports['./types'])
			problems.push('types should match exports["./types"]');
		const targets = [
			pkg.main,
			pkg.types,
			...Object.values(pkg.exports as Record<string, unknown>).flatMap((target) =>
				typeof target === 'string' ? [target] : Object.values(target as Record<string, string>)
			),
			// The CLI copies these from the installed package
			'./registry/registry.json',
			...Object.values(entries).map((entry) => `./src/${entry.files.css}`),
			...Object.values(templates).flatMap((set) => Object.values(set).map((path) => `./${path}`)),
		];
		for (const target of new Set(targets)) {
			if (!published(target)) {
				problems.push(`${target} is not published (add it to "files") or does not exist`);
			}
		}
		expect(problems).toEqual([]);
	});
});

describe('src/index.css', () => {
	const index = stripComments(read(join(SRC, 'index.css')));

	test('declares the layers in order', () => {
		const statements = [...index.matchAll(/@layer\s+([^;{]+);/g)].map((match) =>
			(match[1] as string).split(',').map((name) => name.trim())
		);
		expect(statements).toEqual([LAYERS]);
	});

	test('imports every source file into its layer, and nothing else', () => {
		const imports = [
			...index.matchAll(/@import\s+(?:url\()?\s*(?:"([^"]+)"|'([^']+)')\s*\)?\s*([^;]*);/g),
		].map((match) => `${match[1] ?? match[2]} ${(match[3] as string).trim()}`);
		const expected = [
			...baseModules.map(({ name, path }) => `./${path} layer(shift.${name})`),
			...components.map((name) => `./components/${name}.css layer(shift.core)`),
			...utils.map((name) => `./utils/${name}.css layer(shift.utils)`),
		];
		expect({
			missing: expected.filter((entry) => !imports.includes(entry)),
			extra: imports.filter((entry) => !expected.includes(entry)),
			duplicated: imports.filter((entry, i) => imports.indexOf(entry) !== i),
		}).toEqual({ missing: [], extra: [], duplicated: [] });
	});

	test('every CSS file in src/ is built and imported', () => {
		const known = new Set([
			join(SRC, 'index.css'),
			...baseModules.map(({ path }) => join(SRC, path)),
			...components.map((name) => join(SRC, 'components', `${name}.css`)),
			...utils.map((name) => join(SRC, 'utils', `${name}.css`)),
		]);
		const stray = [
			...srcCss.filter((file) => !known.has(file)).map((file) => `${rel(file)} is never built`),
			...nestedFolders.map((dir) => `${dir}: build.ts doesn't build nested folders`),
		];
		expect(stray).toEqual([]);
	});

	test('src/tokens/tokens.css is generated from tokens/*.json', () => {
		for (const file of readdirSync(join(CORE, 'tokens'))) read(join(CORE, 'tokens', file));
		read(join(CORE, 'scripts/generate-colors.ts'));
		const current = read(join(SRC, 'tokens/tokens.css'));
		// Run `bun run build:tokens` in packages/core when this fails
		expect(current === generateTokensCSS()).toBe(true);
	});
});

// =============================================================================
// CUSTOM PROPERTIES
// =============================================================================

test('the CSS only reads custom properties it defines (or gives a fallback)', () => {
	const undefinedUses = api.varUses
		.filter((use) => !use.fallback && !api.properties.has(use.name))
		.map((use) => `${use.where}: var(${use.name}) is never defined in src/ and has no fallback`);
	expect(undefinedUses).toEqual([]);
});

const siteProperties = parseCss(
	walk(DOCS).filter((file) => /\.(css|astro)$/.test(file) && isSiteCode(file))
).properties;

test('docs, READMEs, templates and the registry only name custom properties core defines or reads', () => {
	const problems: string[] = [];
	const property = /(?<![\w-])--(?:s-|shift-|_)[a-z0-9-]*[a-z0-9](?![\w{*-])/g;
	// Defined by core, or read by it (var(--s-container-max, 80rem) is a hook users can set)
	const known = new Set([...api.properties, ...api.varUses.map((use) => use.name)]);
	for (const { file, text } of everything) {
		for (const match of text.matchAll(property)) {
			const name = match[0];
			if (known.has(name)) continue;
			if (isSiteCode(file) && siteProperties.has(name)) continue;
			problems.push(`${rel(file)}:${lineAt(text, match.index)}: ${name} is not defined in src/`);
		}
	}
	for (const [name, entry] of Object.entries(entries)) {
		const css = read(join(SRC, entry.files.css));
		for (const point of entry.customizationPoints ?? []) {
			if (!new RegExp(`${point}(?![\\w-])`).test(css)) {
				problems.push(
					`registry ${name}: customizationPoints "${point}" is not used in ${entry.files.css}`
				);
			}
		}
	}
	expect(problems).toEqual([]);
});

/** Private properties (--_btn-bg) and the attributes of the CSS file that defines each */
const privateOwners = (() => {
	const owners = new Map<string, Set<string>>();
	for (const file of srcCss) {
		const fileApi = parseCss([file]);
		for (const property of fileApi.properties) {
			if (!property.startsWith('--_')) continue;
			const set = owners.get(property) ?? new Set<string>();
			for (const attribute of fileApi.attributes.keys()) set.add(attribute);
			owners.set(property, set);
		}
	}
	return owners;
})();

test('docs set private properties (--_btn-bg) only where their component reads them', () => {
	// [s-card] { --_btn-bg: red } names a real property, but nothing on a card reads it
	const problems: string[] = [];
	for (const doc of docs) {
		const { file, text } = doc;
		for (const match of text.matchAll(/(?<![\w-])(--_[\w-]+)\s*:/g)) {
			const name = match[1] as string;
			const owners = privateOwners.get(name);
			if (!owners) continue; // reported as undefined above
			const tag = doc.tags.find((item) => item.start <= match.index && match.index < item.end);
			let selector: string;
			if (tag) {
				selector = tag.attributes.map((attribute) => attribute.name).join(' ');
			} else {
				let depth = 0;
				let open = -1;
				for (let i = match.index - 1; i >= 0; i--) {
					if (text[i] === '}') depth++;
					else if (text[i] === '{' && depth-- === 0) {
						open = i;
						break;
					}
				}
				if (open < 0) continue; // prose, not CSS
				const start = Math.max(
					text.lastIndexOf('}', open),
					text.lastIndexOf(';', open),
					text.lastIndexOf('`', open),
					text.lastIndexOf('{', open - 1)
				);
				selector = text.slice(start + 1, open);
			}
			const used = [...selector.matchAll(/(s-[a-z0-9:-]+)/g)].map((item) => item[1] as string);
			if (!used.some((attribute) => owners.has(attribute))) {
				problems.push(
					`${rel(file)}:${lineAt(text, match.index)}: ${name} is only read by elements with ${[...owners].slice(0, 3).join(', ')}; setting it on "${selector.trim().replace(/\s+/g, ' ')}" does nothing`
				);
			}
		}
	}
	expect(problems).toEqual([]);
});

test('token tables give the values the tokens have', () => {
	// | `--s-text-secondary` | neutral-700 | neutral-300 | … |  light-dark(var(--s-neutral-700), …)
	// | `--s-text-sm` | 0.8125rem | 0.875rem | … |               clamp(0.8125rem, …, 0.875rem)
	const tokens = read(join(SRC, 'tokens/tokens.css'));
	// What each pair of table cells should say about a token
	const expected = new Map<string, (first: string, second: string) => string>();
	for (const match of tokens.matchAll(/(--s-[\w-]+):\s*([^;]+);/g)) {
		const value = (match[2] as string).trim();
		const lightDark = value.match(
			/^light-dark\(\s*var\(--s-([\w-]+)\),\s*var\(--s-([\w-]+)\)\s*\)$/
		);
		const clamp = value.match(/^clamp\(\s*([^,]+),[^,]+,\s*([^,)]+)\)$/);
		const pair = lightDark ?? clamp;
		if (pair) {
			expected.set(match[1] as string, () => `${pair[1]?.trim()} | ${pair[2]?.trim()}`);
		} else {
			// A plain value, optionally followed by its size in px: | `--s-space-4` | 1rem | 16px |
			expected.set(match[1] as string, (_, second) => {
				const rem = value.match(/^([\d.]+)rem$/);
				const px = second.endsWith('px') && rem ? `${Number(rem[1]) * 16}px` : second;
				return `${value} | ${px}`;
			});
		}
	}
	const isValue = (cell: string) => /^(?:[a-z]+-\d+|[\d.]+(?:rem|px|em))$/.test(cell);
	const problems: string[] = [];
	for (const { file, text } of docs) {
		for (const match of text.matchAll(
			/^\|\s*`(--s-[\w-]+)`\s*\|\s*`?([^|`]+?)`?\s*\|\s*`?([^|`]+?)`?\s*\|/gm
		)) {
			const [, name, first, second] = match as unknown as [string, string, string, string];
			if (!isValue(first) || !isValue(second)) continue; // a description, not values
			const actual = expected.get(name)?.(first, second);
			const shown = `${first} | ${second}`;
			if (actual !== shown) {
				problems.push(
					`${rel(file)}:${lineAt(text, match.index)}: ${name} is ${actual ? actual.replace(' | ', ', ') : 'not a token'}, not ${first}, ${second}`
				);
			}
		}
	}
	expect(problems).toEqual([]);
});

// =============================================================================
// REGISTRY
// =============================================================================

type Schema = Record<string, unknown>;

/** A small JSON Schema validator: enough for registry/schema.json, and it rejects keywords it doesn't know. */
function validate(value: unknown, schema: Schema, root: Schema, path: string): string[] {
	const supported = [
		'$schema',
		'$id',
		'$defs',
		'title',
		'description',
		'type',
		'const',
		'enum',
		'properties',
		'required',
		'additionalProperties',
		'items',
		'$ref',
	];
	const unknown = Object.keys(schema).filter((key) => !supported.includes(key));
	if (unknown.length > 0)
		return [`schema keyword(s) ${unknown.join(', ')} are not checked; extend validate()`];
	if (typeof schema.$ref === 'string') {
		const target = schema.$ref
			.replace(/^#\//, '')
			.split('/')
			.reduce<unknown>((node, key) => (node as Schema | undefined)?.[key], root);
		return validate(value, target as Schema, root, path);
	}
	const problems: string[] = [];
	const type = schema.type as string | undefined;
	const actual = Array.isArray(value)
		? 'array'
		: Number.isInteger(value)
			? 'integer'
			: typeof value;
	if (type && actual !== type && !(type === 'number' && actual === 'integer')) {
		return [`${path} should be ${type}, not ${actual}`];
	}
	if ('const' in schema && value !== schema.const)
		problems.push(`${path} should be ${JSON.stringify(schema.const)}`);
	if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
		problems.push(`${path} should be one of ${schema.enum.join(', ')}`);
	}
	if (type === 'object' && value && typeof value === 'object') {
		const object = value as Record<string, unknown>;
		const properties = (schema.properties ?? {}) as Record<string, Schema>;
		for (const key of (schema.required ?? []) as string[]) {
			if (!(key in object)) problems.push(`${path}.${key} is required`);
		}
		for (const [key, item] of Object.entries(object)) {
			const inner = properties[key] ?? schema.additionalProperties;
			if (inner === false) problems.push(`${path}.${key} is not allowed`);
			else if (inner && typeof inner === 'object')
				problems.push(...validate(item, inner as Schema, root, `${path}.${key}`));
		}
	}
	if (type === 'array' && Array.isArray(value) && schema.items) {
		value.forEach((item, i) => {
			problems.push(...validate(item, schema.items as Schema, root, `${path}[${i}]`));
		});
	}
	return problems;
}

describe('registry/registry.json', () => {
	test('matches registry/schema.json, and each name is its key', () => {
		const schema = JSON.parse(read(join(CORE, 'registry/schema.json')));
		const problems = validate(registry, schema, schema, 'registry');
		for (const [key, entry] of Object.entries(entries)) {
			if (entry.name !== key) problems.push(`registry.components.${key}.name should be "${key}"`);
		}
		expect(problems).toEqual([]);
	});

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

	test('registryDependencies name components, and each one is needed', () => {
		// Needed: a template element carries the dependency's main attribute (Card renders
		// s-surface, so surface.css styles it), or the component's CSS or templates use a name
		// only the dependency defines. Sharing a name (s-size) is not a reason.
		const problems: string[] = [];
		for (const [name, entry] of Object.entries(entries)) {
			const own = read(join(SRC, entry.files.css));
			const docs = ['astro', 'react', 'vue']
				.map((framework) => templateOf(name, framework))
				.filter((doc): doc is Document => doc !== undefined);
			const usage = [own, ...docs.map((doc) => doc.source)].join('\n');
			const rendered = new Set(
				docs.flatMap((doc) =>
					codeTags(doc).flatMap((tag) => tag.attributes.map((attribute) => attribute.name))
				)
			);
			const ownApi = parseCss([join(SRC, entry.files.css)]);
			for (const dep of entry.registryDependencies) {
				const depEntry = entries[dep];
				if (!depEntry) {
					problems.push(`registry ${name}: registryDependencies "${dep}" is not a component`);
					continue;
				}
				const depApi = parseCss([join(SRC, depEntry.files.css)]);
				const distinctive = [
					...[...depApi.attributes.keys()].filter((item) => !ownApi.attributes.has(item)),
					...[...depApi.classes].filter((item) => !ownApi.classes.has(item)),
				];
				const named = distinctive.some((item) =>
					new RegExp(`(?<![\\w-])${item}(?![\\w-])`).test(usage)
				);
				const main = depEntry.attributes[0];
				if (!named && !(main && rendered.has(main))) {
					problems.push(
						`registry ${name}: nothing in ${entry.files.css} or its templates needs ${dep}; remove it from registryDependencies`
					);
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test("components don't style a utility's attribute on every element", () => {
		// select.css styling a bare [s-select] would turn <p s-select="none"> into a select box
		const shared = [...parseCss(sharedCss).standalone];
		const isUtility = (attribute: string) =>
			shared.some((key) => key === attribute || key.startsWith(`${attribute}=`));
		const problems: string[] = [];
		for (const name of components) {
			const own = parseCss([componentCss(name)]);
			for (const [attribute, values] of own.attributes) {
				if (!isUtility(attribute)) continue;
				for (const [value, elements] of values.elements) {
					const key = value === '' ? attribute : `${attribute}=${value}`;
					if (own.standalone.has(key) && elements.has('*')) {
						problems.push(
							`components/${name}.css: [${key.replace(/=(.*)/, '="$1"')}] on its own also matches the ${attribute} utility; qualify it with an element or another attribute`
						);
					}
				}
			}
		}
		expect(problems).toEqual([]);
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
				if (!listed.has(attribute))
					problems.push(`registry ${name}: add "${attribute}" to attributes`);
			}
		}
		expect(problems).toEqual([]);
	});
});

// =============================================================================
// TYPES
// =============================================================================

describe('types', () => {
	const { types, problems: memberProblems } = parseShiftAttributes();

	test('ShiftAttributes only has quoted s-* attribute members', () => {
		expect(memberProblems).toEqual([]);
	});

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
			// Presence (ShiftBooleanAttr) is allowed exactly when a bare [s-x] selector exists
			const presence = union.markers.has('') || union.markers.has(TRUE);
			if (presence && !values.bare) {
				problems.push(
					`'${name}': no [${name}] selector styles it without a value; remove ShiftBooleanAttr`
				);
			}
			if (!presence && values.bare) {
				problems.push(`'${name}': [${name}] styles it without a value; add ShiftBooleanAttr`);
			}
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

	test('types/index.d.ts re-exports every type in attributes.d.ts, from a file that exists', () => {
		const index = stripTsComments(read(join(CORE, 'types/index.d.ts')));
		const problems: string[] = [];
		const exported = new Set<string>();
		for (const match of index.matchAll(
			/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g
		)) {
			const module = (match[2] as string).replace(/\.js$/, '.d.ts');
			if (!existsExact(join(CORE, 'types', module)))
				problems.push(`types/index.d.ts: '${match[2]}' does not exist`);
			for (const name of (match[1] as string).split(',')) {
				const clean = name
					.trim()
					.replace(/^type\s+/, '')
					.split(/\s+as\s+/)[0] as string;
				if (clean) exported.add(clean);
			}
		}
		for (const name of declaredTypes) {
			if (!exported.has(name)) problems.push(`types/index.d.ts: add ${name} to the export list`);
		}
		for (const name of exported) {
			if (!declaredTypes.includes(name))
				problems.push(`types/index.d.ts: ${name} is not declared in attributes.d.ts`);
		}
		expect(problems).toEqual([]);
	});

	test('attributes.d.ts is read by this suite', () => {
		expect(attributesDts.length).toBeGreaterThan(0);
	});
});

// =============================================================================
// TEMPLATES
// =============================================================================

/**
 * Tags outside block comments (the markup a template renders, not its JSDoc examples), each
 * readable spread replaced by the attributes it sets
 */
const codeTags = (doc: Document): Tag[] => {
	const comments = [...doc.text.matchAll(/\/\*[\s\S]*?\*\//g)].map(
		(match) => [match.index, match.index + match[0].length] as const
	);
	return doc.tags
		.filter((tag) => !comments.some(([start, end]) => start <= tag.start && tag.start < end))
		.map((tag) => ({
			...tag,
			attributes: tag.attributes.flatMap((attribute) => {
				if (attribute.name !== '...') return [attribute];
				const spread = spreadAttributes(attribute.expression ?? '', doc.script);
				// tagProblems reports a spread it can't read
				return 'error' in spread ? [attribute] : spread.attributes;
			}),
		}));
};

/** Identifiers an expression reads, following const declarations */
const identifiersIn = (expression: string, script: Script, depth = 0): string[] => {
	const code = expression
		.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ' ')
		.replace(/\b(?:Astro\.)?props\./g, '');
	const names = [...code.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)]
		.map((match) => match[0])
		.filter((name) => !['undefined', 'null', 'true', 'false'].includes(name));
	return names.flatMap((name) => {
		const value = depth < 5 ? constant(name, script) : null;
		return typeof value === 'string' ? identifiersIn(value, script, depth + 1) : [name];
	});
};

/** Props that feed an s-* attribute, with the values they accept and their defaults */
const stylingProps = (doc: Document) => {
	const props = new Map<string, { values: string; defaults: string }>();
	for (const tag of codeTags(doc)) {
		for (const attribute of tag.attributes) {
			if (!attribute.name.startsWith('s-') || attribute.expression === undefined) continue;
			for (const name of identifiersIn(attribute.expression, doc.script)) {
				if (propDeclarations(name, doc.script).length === 0) continue;
				const values = propValues(name, doc.script);
				const defaults = propDefaults(name, doc.script);
				props.set(name, {
					values:
						'error' in values ? 'any string' : values.values.map(showValue).sort().join(' | '),
					defaults:
						'error' in defaults || defaults.length === 0
							? 'nothing'
							: defaults.map((value) => value.replace(/"/g, "'").replace(/\s+/g, ' ')).join(', '),
				});
			}
		}
	}
	return props;
};

const templateOf = (component: string, framework: string) => {
	const path = templates[component]?.[framework];
	return path ? templateDocs.find((doc) => doc.file === join(CORE, path)) : undefined;
};

function declaredProps(code: string): Map<string, string> {
	const props = new Map<string, string>();
	const start = code.search(/interface\s+\w*Props\b[^{]*\{/);
	if (start === -1) return props;
	const open = code.indexOf('{', start);
	let depth = 0;
	let end = open;
	for (; end < code.length; end++) {
		if (code[end] === '{') depth++;
		else if (code[end] === '}' && --depth === 0) break;
	}
	const body = code.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
	for (const member of splitTopLevel(body, ';').flatMap((part) =>
		part.split(/\n(?=\s*['"]?[\w-]+['"]?\??\s*:)/)
	)) {
		const match = member.trim().match(/^['"]?([\w-]+)['"]?\??\s*:\s*([\s\S]+)$/);
		if (match) props.set(match[1] as string, (match[2] as string).trim());
	}
	return props;
}

/**
 * For each attribute (s-x) and attribute value (s-x=v) in a component's CSS: whether some
 * selector styles the element carrying it (a subject), and which attributes the styled
 * element carries when it only sets context ([s-menu="end"] > [s-menu-items]).
 */
function selectorRoles(css: string) {
	const subjects = new Set<string>();
	const contexts = new Map<string, Set<string>>();
	const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const attributesIn = (compound: string) =>
		[...compound.matchAll(/\[(s-(?:[a-z0-9-]|\\:)+)(?:="([^"]*)")?\]/g)].map((match) => ({
			name: unescapeAttribute(match[1] as string),
			key:
				match[2] === undefined
					? unescapeAttribute(match[1] as string)
					: `${unescapeAttribute(match[1] as string)}=${match[2]}`,
		}));
	for (const match of text.matchAll(/([^{};]+)\{/g)) {
		const prelude = (match[1] as string).trim();
		if (prelude.startsWith('@')) continue;
		// Blank (…) so :not([s-x]) and :is(a, b) don't split or count
		let blanked = '';
		let depth = 0;
		for (const char of prelude) {
			if (char === '(') depth++;
			blanked += depth > 0 ? ' ' : char;
			if (char === ')') depth--;
		}
		for (const selector of blanked.split(',')) {
			const compounds = selector
				.trim()
				.split(/\s*[>+~]\s*|\s+/)
				.filter(Boolean);
			const subject = compounds.at(-1) ?? '';
			compounds.forEach((compound, index) => {
				for (const { key } of attributesIn(compound)) {
					if (index === compounds.length - 1) {
						subjects.add(key);
					} else {
						const set = contexts.get(key) ?? new Set<string>();
						for (const { name } of attributesIn(subject)) set.add(name);
						contexts.set(key, set);
					}
				}
			});
		}
	}
	return { subjects, contexts };
}

describe('templates', () => {
	test('only use attributes, values and classes their component styles', () => {
		// Scoped to the component's own CSS and its registryDependencies: a size only button.css
		// defines fails in a modal
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const entry = entries[component];
			if (!entry) continue; // reported by the registry tests
			const scope = scopeOf([component]);
			for (const framework of ['astro', 'react', 'vue']) {
				const doc = templateOf(component, framework);
				if (!doc) continue; // reported by the registry tests
				for (const tag of doc.tags) {
					problems.push(
						...tagProblems(tag, scope, doc.script, doc.source, {
							context: ` in ${entry.files.css}`,
						})
					);
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test("always render their component's main attribute, so the base styles apply", () => {
		// <Card> with no props must still render s-card: s-card={variant} renders nothing when
		// variant is unset. Write s-card={variant ?? ''}.
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const main = entries[component]?.attributes[0];
			if (!main) continue;
			const freeText = parseCss([componentCss(component)]).freeText.has(main);
			for (const framework of ['astro', 'react', 'vue']) {
				const doc = templateOf(component, framework);
				if (!doc) continue;
				const tags = codeTags(doc).filter((tag) =>
					tag.attributes.some((attribute) => attribute.name === main)
				);
				if (tags.length === 0) problems.push(`${rel(doc.file)}: never renders ${main}`);
				for (const tag of tags) {
					const attribute = tag.attributes.find((item) => item.name === main);
					if (attribute?.expression === undefined) continue;
					const result = expressionValues(attribute.expression, doc.script, doc.source);
					if ('error' in result) {
						if (!freeText)
							problems.push(`${tag.where}: can't tell whether ${main} is always rendered`);
						continue;
					}
					if (result.values.some((value) => value === ABSENT || value === FALSE)) {
						problems.push(
							`${tag.where}: ${main}={${attribute.expression.trim()}} can render nothing, so the element loses its ${component} styles; give it a fallback ('')`
						);
					}
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test('render the elements a value needs, when the CSS styles it only through them', () => {
		// [s-menu="end"] > [s-menu-items] only does something if the template renders
		// [s-menu-items] inside; otherwise position="end" has no effect.
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const entry = entries[component];
			if (!entry) continue;
			const { subjects, contexts } = selectorRoles(read(join(SRC, entry.files.css)));
			for (const framework of ['astro', 'react', 'vue']) {
				const doc = templateOf(component, framework);
				if (!doc) continue;
				const tags = codeTags(doc);
				const rendered = new Set(tags.flatMap((tag) => tag.attributes.map((item) => item.name)));
				for (const [attribute, values] of valuesByAttribute(doc, true)) {
					for (const value of values) {
						const key = value === '' ? attribute : `${attribute}=${value}`;
						const needs = contexts.get(key);
						if (subjects.has(key) || !needs) continue;
						if (![...needs].some((name) => rendered.has(name))) {
							problems.push(
								`${rel(doc.file)}: ${key.replace(/=(.*)/, '="$1"')} is only styled through ${[...needs].map((name) => `[${name}]`).join(' or ')}, which the template doesn't render`
							);
						}
					}
				}
			}
		}
		expect(problems).toEqual([]);
	});

	/** The string values each s-* attribute can take in a template (not in its JSDoc examples) */
	const valuesByAttribute = (doc: Document, withPresence = false) => {
		const found = new Map<string, Set<string>>();
		for (const tag of codeTags(doc)) {
			for (const attribute of tag.attributes) {
				if (!attribute.name.startsWith('s-')) continue;
				const values =
					attribute.expression !== undefined
						? expressionValues(attribute.expression, doc.script, doc.source)
						: { values: [attribute.literal ?? ''] };
				if ('error' in values) continue; // reported above
				const set = found.get(attribute.name) ?? new Set<string>();
				for (const value of values.values) {
					if (value === TRUE || (withPresence && value === '')) set.add('');
					else if (!isMarker(value) && value !== '') set.add(value);
				}
				found.set(attribute.name, set);
			}
		}
		return found;
	};

	test('offer the same attributes and values in every framework, and every value the CSS styles', () => {
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const entry = entries[component];
			if (!entry) continue;
			const byFramework = ['astro', 'react', 'vue'].map((framework) => {
				const doc = templateOf(component, framework);
				return { framework, doc, values: doc ? valuesByAttribute(doc) : new Map() };
			});
			const own = parseCss([join(SRC, entry.files.css)]).attributes;
			const deps = parseCss(
				dependencyClosure(component).map((dep) => join(SRC, entries[dep]?.files.css ?? ''))
			).attributes;
			const attributes = new Set(byFramework.flatMap(({ values }) => [...values.keys()]));
			for (const attribute of attributes) {
				const styled = own.get(attribute) ?? deps.get(attribute);
				const cssValues = styled ? allValues(styled) : new Set<string>();
				for (const { doc, values } of byFramework) {
					if (!doc) continue;
					const offered: Set<string> | undefined = values.get(attribute);
					if (!offered) {
						problems.push(
							`${rel(doc.file)}: doesn't set ${attribute}, which the other ${component} templates do`
						);
						continue;
					}
					for (const value of cssValues) {
						if (!offered.has(value) && !(DEFAULT_VALUES[attribute] ?? []).includes(value)) {
							problems.push(
								`${rel(doc.file)}: can't set ${attribute}="${value}", which ${entry.files.css} styles`
							);
						}
					}
				}
			}
		}
		expect([...new Set(problems)]).toEqual([]);
	});

	test('declare the same props, with the same types, in every framework', () => {
		// Framework-native props and HTML attributes pass through everywhere, so they're skipped
		const NATIVE = new Set([
			...['class', 'as', 'modelValue', 'children'],
			...['id', 'name', 'value', 'type', 'disabled', 'required', 'placeholder', 'open', 'title'],
			...['href', 'rows', 'autocomplete', 'readonly', 'ariaLabel', 'ariaLabelledby'],
			...['aria-label', 'aria-labelledby'],
		]);
		const normalize = (type: string, code: string) => {
			const union = resolveUnion(type, new Map([...attributeAliases, ...typeAliases(code)]));
			if (!union.free && union.lists.length === 0 && union.unresolved.length === 0) {
				return [...union.values, ...union.markers].sort().join(' | ');
			}
			return type
				.replace(/\bReactNode\b/g, 'string')
				.replace(/\s+/g, ' ')
				.replace(/^\| /, '')
				.trim();
		};
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const declared = ['astro', 'react', 'vue'].flatMap((framework) => {
				const doc = templateOf(component, framework);
				return doc
					? [{ file: rel(doc.file), code: doc.script.code, props: declaredProps(doc.script.code) }]
					: [];
			});
			const names = new Set(declared.flatMap(({ props }) => [...props.keys()]));
			for (const name of names) {
				if (NATIVE.has(name)) continue;
				const types = declared.map(({ file, code, props }) => ({
					file,
					code,
					type: props.get(name),
				}));
				for (const { file, type } of types) {
					if (type === undefined) {
						problems.push(
							`${file}: has no ${name} prop, which the other ${component} templates have`
						);
					}
				}
				const distinct = new Set(
					types.flatMap(({ type, code }) => (type ? [normalize(type, code)] : []))
				);
				if (distinct.size > 1) {
					problems.push(
						`${component}: ${name} has different types: ${types.map(({ file, type }) => `${file.split('/').at(-1)}: ${type}`).join('; ')}`
					);
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test('use the same prop names, values and defaults for s-* attributes in every framework', () => {
		const problems: string[] = [];
		for (const component of Object.keys(templates)) {
			const byFramework = ['astro', 'react', 'vue']
				.map((framework) => templateOf(component, framework))
				.filter((doc): doc is Document => doc !== undefined)
				.map((doc) => ({ doc, props: stylingProps(doc) }));
			const names = new Set(byFramework.flatMap(({ props }) => [...props.keys()]));
			for (const name of names) {
				const shapes = byFramework.map(({ doc, props }) => ({ doc, shape: props.get(name) }));
				const present = shapes.filter(({ shape }) => shape !== undefined);
				for (const { doc } of shapes.filter(({ shape }) => shape === undefined)) {
					const others = present.map(({ doc: other }) => rel(other.file)).join(', ');
					problems.push(
						`${rel(doc.file)}: has no "${name}" prop setting an s-* attribute, unlike ${others}`
					);
				}
				const [first, ...rest] = present;
				for (const { doc, shape } of rest) {
					if (!first?.shape || !shape) continue;
					if (shape.values !== first.shape.values) {
						problems.push(
							`${rel(doc.file)}: "${name}" accepts ${shape.values}, but in ${rel(first.doc.file)} ${first.shape.values}`
						);
					}
					if (shape.defaults !== first.shape.defaults) {
						problems.push(
							`${rel(doc.file)}: "${name}" defaults to ${shape.defaults}, but in ${rel(first.doc.file)} to ${first.shape.defaults}`
						);
					}
				}
			}
		}
		expect(problems).toEqual([]);
	});
});

/**
 * <Button variant="…"> in code examples and template JSDoc must use values the template's
 * prop accepts. Examples in a ```tsx or ```vue fence are checked against that framework's
 * template, the rest against the Astro one.
 */
/** Attribute names elements accept natively (lowercased), read from React's DOM attribute types */
const NATIVE_ATTRIBUTES = (() => {
	const types = read(join(import.meta.dir, '../node_modules/@types/react/index.d.ts'));
	const names = new Set(['class', 'for', 'style', 'key', 'ref', 'slot', 'is']);
	for (const match of types.matchAll(/interface \w*Attributes\b[^{;]*\{/g)) {
		const start = match.index + match[0].length - 1;
		const body = types.slice(start, skipBraces(types, start));
		for (const member of body.matchAll(/^\s*(?:"([\w-]+)"|([A-Za-z]\w*))\??:/gm)) {
			names.add(((member[1] ?? member[2]) as string).toLowerCase());
		}
	}
	return names;
})();
const isNativeAttribute = (name: string) =>
	NATIVE_ATTRIBUTES.has(name.toLowerCase()) || /^(?:aria-|data-|on[a-z]|v-|@|#)|:/.test(name);

test('native attributes come from the React DOM types', () => {
	for (const name of ['type', 'tabindex', 'aria-label', 'href', 'disabled', 'onClick']) {
		expect(isNativeAttribute(name)).toBe(true);
	}
	for (const name of ['varient', 'sise', 'tone']) expect(isNativeAttribute(name)).toBe(false);
});

test('component examples only pass values the template accepts', () => {
	const byName = new Map<string, string>();
	for (const [component, set] of Object.entries(templates)) {
		const file = Object.values(set)[0];
		if (file) byName.set(basename(file).replace(/\.\w+$/, ''), component);
	}
	const problems: string[] = [];
	for (const doc of everything) {
		const isTemplate = templateDocs.includes(doc);
		const fences = fencesOf(doc.text, doc.file);
		const rendered = new Set(codeTags(doc).map((tag) => tag.start));
		for (const tag of doc.tags) {
			const component = byName.get(tag.name);
			if (!component && isTemplate && !rendered.has(tag.start) && /^[A-Z]/.test(tag.name)) {
				problems.push(
					`${tag.where}: the example uses <${tag.name}>, which is not a template in the registry`
				);
			}
			if (!component) continue;
			const inFence = fences.some((fence) => fence.start <= tag.start && tag.start < fence.end);
			if (!isTemplate && !inFence) continue; // a docs-site component, not ours
			const framework = tag.framework === 'html' ? 'astro' : tag.framework;
			const template = templateOf(component, framework);
			if (!template) continue;
			for (const attribute of tag.attributes) {
				if (attribute.literal === undefined) continue;
				const accepted = propValues(attribute.name, template.script);
				if ('error' in accepted) {
					const declared = propDeclarations(attribute.name, template.script).length > 0;
					if (!declared && !isNativeAttribute(attribute.name)) {
						problems.push(
							`${tag.where}: <${tag.name} ${attribute.name}="${attribute.literal}">: ${rel(template.file)} has no ${attribute.name} prop`
						);
					}
					continue; // a native attribute, or a prop that isn't a literal union (href, label…)
				}
				if (!accepted.values.includes(attribute.literal)) {
					const options = accepted.values.filter((value) => !isMarker(value)).join(', ');
					problems.push(
						`${tag.where}: <${tag.name} ${attribute.name}="${attribute.literal}">: ${rel(template.file)} accepts ${options || 'no string values'}`
					);
				}
			}
		}
	}
	expect(problems).toEqual([]);
});

// =============================================================================
// DOCS SITE
// =============================================================================

describe('docs site', () => {
	const pages = walk(join(DOCS, 'content/docs'))
		.filter((file) => file.endsWith('.mdx'))
		.map((file) =>
			relative(join(DOCS, 'content/docs'), file)
				.split(sep)
				.join('/')
				.replace(/\.mdx$/, '')
		);

	test('every component has a page', () => {
		const missing = components
			.filter((name) => !existsExact(join(DOCS, 'content/docs/components', `${name}.mdx`)))
			.map((name) => `apps/docs/src/content/docs/components/${name}.mdx`);
		expect(missing).toEqual([]);
	});

	test('every utility file has a page', () => {
		const missing = utils
			.map((name) => `utilities/${UTILITY_DOCS_PAGES[name] ?? name}`)
			.filter((page) => !pages.includes(page))
			.map((page) => `apps/docs/src/content/docs/${page}.mdx`);
		expect(missing).toEqual([]);
	});

	test('every attribute in the CSS is documented', () => {
		const text = docs
			.filter((doc) => doc.file.endsWith('.mdx'))
			.map((doc) => doc.text)
			.join('\n');
		const missing = [...api.attributes.keys()]
			.filter((name) => !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text))
			.map((name) => `${name} is not mentioned on any docs page`);
		expect(missing).toEqual([]);
	});

	test('the navigation lists every page, and every link resolves', () => {
		const navigation = stripTsComments(read(join(DOCS, 'data/navigation.ts')));
		const hrefs = [...navigation.matchAll(/href:\s*['"]([^'"]+)['"]/g)].map(
			(match) => match[1] as string
		);
		const resolves = (href: string) => {
			const path = href.replace(/^\//, '');
			return (
				pages.includes(path) ||
				existsExact(join(DOCS, 'pages', `${path}.astro`)) ||
				existsExact(join(DOCS, 'pages', path, 'index.astro'))
			);
		};
		expect({
			broken: hrefs.filter((href) => !resolves(href)),
			unlisted: pages.filter((page) => page !== 'index' && !hrefs.includes(`/${page}`)),
		}).toEqual({ broken: [], unlisted: [] });
	});
});

// =============================================================================
// DOCS, READMES, FIXTURES, CLI
// =============================================================================

describe('docs, READMEs, fixtures and CLI', () => {
	const usedCounterExamples = new Map<string, Set<string>>();
	const usedUnchecked = new Set<string>();
	const COUNTER_EXAMPLE_HINT =
		'(an example that is wrong on purpose, e.g. "this does not work", goes in COUNTER_EXAMPLES in tests/consistency/lists.ts)';
	const withHint = (problems: string[]) =>
		problems.length > 0 ? [...problems, COUNTER_EXAMPLE_HINT] : problems;
	const counterOptions = (file: string) => {
		const used = usedCounterExamples.get(rel(file)) ?? new Set<string>();
		usedCounterExamples.set(rel(file), used);
		return { counterExamples: COUNTER_EXAMPLES[rel(file)] ?? [], usedCounterExamples: used };
	};

	test('markup only uses attributes, values and classes the CSS defines', () => {
		// Each element is checked against the components it uses (found from attributes only one
		// component has) plus the shared CSS: <article s-card s-size="xl"> fails because only
		// button.css styles xl
		const problems: string[] = [];
		for (const doc of docs) {
			for (const tag of doc.tags) {
				const used = componentsOn(tag.attributes);
				problems.push(
					...tagProblems(tag, scopeOf(used), doc.script, doc.source, {
						allowKnownMissing: doc.file.startsWith(DOCS),
						usedUnchecked,
						...counterOptions(doc.file),
					})
				);
			}
		}
		expect(withHint(problems)).toEqual([]);
	});

	test('selectors, attribute mentions and inline code name things the CSS defines', () => {
		const problems: string[] = [];
		for (const doc of docs) {
			const { file, text } = doc;
			const { counterExamples, usedCounterExamples: used } = counterOptions(file);
			const inTag = (offset: number) =>
				doc.tags.some((tag) => tag.start <= offset && offset < tag.end);
			const where = (offset: number) => `${rel(file)}:${lineAt(text, offset)}`;
			const check = (name: string, value: string | undefined, offset: number, shown: string) => {
				if (counterExamples.includes(shown)) {
					used.add(shown);
					return;
				}
				const values = api.attributes.get(name);
				if (!values) {
					problems.push(`${where(offset)}: ${shown}: ${name} has no matching CSS`);
				} else if (value !== undefined && value !== '' && !api.freeText.has(name)) {
					const problem = valueProblem(name, value, values);
					if (problem) problems.push(`${where(offset)}: ${problem}`);
				}
			};
			// [s-x="v"] in CSS, <style>, code fences and JS strings
			for (const match of text.matchAll(/\[s-[^\]]*\]/g)) {
				const parts = match[0].match(ATTRIBUTE_SELECTOR);
				if (!parts) {
					problems.push(`${where(match.index)}: ${match[0]} is a selector these checks can't read`);
					continue;
				}
				check(
					unescapeAttribute(parts[1] as string),
					parts[3] ?? parts[4] ?? parts[5],
					match.index,
					match[0]
				);
			}
			// s-x="v" outside a tag: prose, tables, console output
			for (const match of text.matchAll(
				/(?<![\w:.[$-])(s-[a-z0-9:-]+)=(?:"([^"{}$]*)"|'([^'{}$]*)')/g
			)) {
				if (inTag(match.index)) continue;
				check(match[1] as string, match[2] ?? match[3], match.index, match[0]);
			}
			// `s-x` and `.s-x` in Markdown inline code
			if (/\.(md|mdx)$/.test(file)) {
				const fences = fencesOf(text, file);
				for (const match of text.matchAll(/`([^`\n]+)`/g)) {
					if (fences.some((fence) => fence.start <= match.index && match.index < fence.end))
						continue;
					const token = (match[1] as string).trim();
					const name = token.match(/^\.?(s-[a-z0-9:_-]+)$/)?.[1];
					if (!name) continue;
					const isClass = api.classes.has(name) || KNOWN_MISSING_CLASSES.includes(name);
					if (token.startsWith('.') ? !isClass : !isClass && !api.attributes.has(name)) {
						problems.push(
							`${where(match.index)}: \`${token}\` is not a ${token.startsWith('.') ? 'class' : 'class or attribute'} in src/`
						);
					}
				}
			}
		}
		expect(withHint(problems)).toEqual([]);
	});

	test('import paths, CDN links and layer names exist', () => {
		const problems: string[] = [];
		const exportKeys = new Set(Object.keys(pkg.exports));
		for (const { file, text } of [...everything, load(join(CORE, 'src/index.css'))]) {
			const where = (offset: number) => `${rel(file)}:${lineAt(text, offset)}`;
			// https://unpkg.com/@shift-css/core/…, https://cdn.jsdelivr.net/npm/@shift-css/core@x/…
			const cdn =
				/https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net\/npm)\/@shift-css\/core(?:@[\w.^~-]+)?(\/[\w./-]*)?/g;
			for (const match of text.matchAll(cdn)) {
				const path = (match[1] ?? '').replace(/^\//, '').replace(/[.]$/, '');
				if (path !== '' && !published(path)) {
					problems.push(
						`${where(match.index)}: ${match[0]}: CDNs serve files, and ${path} is not a published file`
					);
				}
			}
			const withoutCdn = text.replace(cdn, (url) => ' '.repeat(url.length));
			for (const match of withoutCdn.matchAll(
				/(?<![\w.-])(node_modules\/)?@shift-css\/core(@[\w.^~-]+)?(\/[\w./-]*)?/g
			)) {
				const subpath = (match[3] ?? '').replace(/[.]+$/, '');
				if (match[1]) {
					if (subpath && !published(subpath.slice(1))) {
						problems.push(`${where(match.index)}: ${match[0]} is not a published file`);
					}
				} else if (!match[2] && !exportKeys.has(`.${subpath}`)) {
					problems.push(
						`${where(match.index)}: "@shift-css/core${subpath}" is not in package.json exports`
					);
				}
			}
			for (const match of text.matchAll(/(?<![\w.-])shift\.([a-z][a-z-]*)(?![\w-])(?!\.[a-z])/g)) {
				if (['css', 'min', 'config', 'd'].includes(match[1] as string)) continue;
				if (!LAYERS.includes(match[0])) {
					problems.push(`${where(match.index)}: ${match[0]} is not a layer (${LAYERS.join(', ')})`);
				}
			}
		}
		expect(problems).toEqual([]);
	});

	test('exception lists have no stale entries', () => {
		// Runs after the tests above, which record what they used
		const problems: string[] = [];
		for (const [file, examples] of Object.entries(COUNTER_EXAMPLES)) {
			for (const example of examples) {
				if (!usedCounterExamples.get(file)?.has(example)) {
					problems.push(`remove '${example}' from COUNTER_EXAMPLES['${file}']`);
				}
			}
		}
		for (const key of Object.keys(UNCHECKED_BINDINGS)) {
			if (!usedUnchecked.has(key)) problems.push(`remove '${key}' from UNCHECKED_BINDINGS`);
		}
		const usedClasses = new Set(
			docs
				.filter((doc) => doc.file.startsWith(DOCS))
				.flatMap((doc) =>
					doc.tags.flatMap((tag) =>
						tag.attributes.flatMap((attribute) => classesOf(attribute, doc.script).names)
					)
				)
		);
		for (const name of KNOWN_MISSING_CLASSES) {
			if (api.classes.has(name) || !usedClasses.has(name))
				problems.push(`remove '${name}' from KNOWN_MISSING_CLASSES`);
		}
		for (const [attribute, values] of Object.entries(DEFAULT_VALUES)) {
			const styled = api.attributes.get(attribute);
			for (const value of values) {
				if (!styled) problems.push(`DEFAULT_VALUES: ${attribute} is not in the CSS`);
				else if (allValues(styled).has(value)) {
					problems.push(
						`DEFAULT_VALUES: ${attribute}="${value}" has its own selector now; remove it`
					);
				} else if (styled.emptyOnly) {
					// [s-badge=""] rules: "default" misses them, so it isn't the same as bare
					problems.push(
						`DEFAULT_VALUES: [${attribute}=""] rules don't match ${attribute}="${value}"; render ${attribute}="" for the default instead`
					);
				}
			}
		}
		for (const attribute of SINGLE_TOKEN_ATTRIBUTES) {
			if (!api.attributes.get(attribute)?.tokens.size) {
				problems.push(`SINGLE_TOKEN_ATTRIBUTES: ${attribute} has no ~= selectors; remove it`);
			}
		}
		for (const [util, page] of Object.entries(UTILITY_DOCS_PAGES)) {
			if (!utils.includes(util))
				problems.push(`UTILITY_DOCS_PAGES: utils/${util}.css does not exist`);
			if (existsExact(join(DOCS, 'content/docs/utilities', `${util}.mdx`))) {
				problems.push(
					`UTILITY_DOCS_PAGES: utilities/${util}.mdx exists; remove the entry (${page})`
				);
			}
		}
		expect(problems).toEqual([]);
	});
});

test('a test checks that each file kind is read', () => {
	// The frameworks the readers know: a new template extension needs a framework
	const unknown = templateFiles.filter((file) => frameworkOf(file) === 'html').map(rel);
	expect(unknown).toEqual([]);
	expect(registryPath.length).toBeGreaterThan(0);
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
