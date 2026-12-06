/**
 * The stylesheet `shift-css init` writes must be valid CSS that uses Shift's real layers and
 * import paths.
 */

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateConfig, generateStylesheet } from '../src/core/generator.ts';
import type { DetectedFramework } from '../src/types.ts';

const core = join(import.meta.dir, '../../core');
const exportKeys = Object.keys(
	JSON.parse(readFileSync(join(core, 'package.json'), 'utf-8')).exports as Record<string, unknown>
);
const coreLayers = readFileSync(join(core, 'src/index.css'), 'utf-8')
	.match(/@layer\s+([^;{]+);/)?.[1]
	?.split(',')
	.map((name) => name.trim());

const bootstrap = {
	file: { relativePath: 'src/legacy/bootstrap.min.css' },
} as DetectedFramework;

/** CSS without comments, and the commented-out @import lines (which users uncomment) */
const parse = (css: string) => ({
	code: css.replace(/\/\*[\s\S]*?\*\//g, ''),
	commented: [...css.matchAll(/\/\*\s*(@import[^*]*?;)\s*\*\//g)].map(
		(match) => match[1] as string
	),
});

/** Top-level statements: `@x …;`, `@x … { … }` and rules like `:root { … }` */
function statements(code: string): string[] {
	const found: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < code.length; i++) {
		const char = code[i];
		if (char === '{') depth++;
		else if (char === '}') depth--;
		if ((char === ';' && depth === 0) || (char === '}' && depth === 0)) {
			found.push(code.slice(start, i + 1).trim());
			start = i + 1;
		}
	}
	return found.filter(Boolean);
}

/** @import lines that browsers ignore: any after a statement other than @charset, @import or @layer x, y; */
function ignoredImports(code: string): string[] {
	const all = statements(code);
	const firstOther = all.findIndex(
		(statement) => !/^@(charset|import|layer)\b[^{]*;$/.test(statement)
	);
	if (firstOther === -1) return [];
	return all.slice(firstOther).filter((statement) => statement.startsWith('@import'));
}

test('the import-order check sees every kind of statement', () => {
	expect(ignoredImports('@layer a, b;\n@import "x";\n:root { color: red; }')).toEqual([]);
	expect(ignoredImports(':root { color: red; }\n@import "x";')).toEqual(['@import "x";']);
	expect(ignoredImports('@media print { a { b: c; } }\n@import "x";')).toEqual(['@import "x";']);
	expect(ignoredImports('@layer a { }\n@import "x";')).toEqual(['@import "x";']);
	expect(ignoredImports('@charset "utf-8";\n@import "x";')).toEqual([]);
	expect(ignoredImports('@charset "utf-8";\n@layer a, b;\n@import "x";')).toEqual([]);
});

test('legacy imports are always relative, even from a dot folder', () => {
	const at = (stylesheet: string, file: string) =>
		parse(
			generateStylesheet(
				'hybrid',
				[{ file: { relativePath: file } } as DetectedFramework],
				stylesheet
			)
		).commented;
	expect(at('shift.css', '.vendor/bootstrap.css')).toEqual([
		'@import "./.vendor/bootstrap.css" layer(legacy);',
	]);
	expect(at('src/shift.css', 'src/legacy/a.css')).toEqual([
		'@import "./legacy/a.css" layer(legacy);',
	]);
	expect(at('src/shift.css', 'vendor/a.css')).toEqual(['@import "../vendor/a.css" layer(legacy);']);
});

describe.each(['greenfield', 'hybrid'] as const)('%s stylesheet', (mode) => {
	const css = generateStylesheet(
		mode,
		mode === 'hybrid' ? [bootstrap] : [],
		'src/styles/shift.css'
	);
	const { code, commented } = parse(css);

	test('declares the layers @shift-css/core uses, in its order', () => {
		const declared = code
			.match(/@layer\s+([^;{]+);/)?.[1]
			?.split(',')
			.map((name) => name.trim());
		expect(coreLayers).toBeDefined();
		expect(declared).toEqual(mode === 'hybrid' ? ['legacy', ...(coreLayers ?? [])] : coreLayers);
	});

	test('only imports @shift-css/core entry points that exist', () => {
		const specifiers = [...code.matchAll(/@import\s+"(@shift-css\/core[^"]*)"/g)].map((match) =>
			(match[1] as string).replace('@shift-css/core', '.')
		);
		expect(specifiers.length).toBeGreaterThan(0);
		expect(specifiers.filter((key) => !exportKeys.includes(key))).toEqual([]);
	});

	test('keeps every @import before other rules, even after uncommenting', () => {
		// @import after any rule but @layer statements is ignored by browsers
		const uncommented = parse(css.replace(/\/\*\s*(@import[^*]*?;)\s*\*\//g, '$1')).code;
		expect(statements(uncommented).some((statement) => statement.startsWith('@import'))).toBe(true);
		expect(ignoredImports(uncommented)).toEqual([]);
		// A user's styles go after the imports, where the comment says
		expect(ignoredImports(`${uncommented}\n:root { color: red; }`)).toEqual([]);
	});

	test('sets the hues init asked for, with the names core reads', () => {
		const core = readFileSync(join(import.meta.dir, '../../core/src/tokens/tokens.css'), 'utf-8');
		const hues = { primary: 320, secondary: 10, accent: 90, neutral: 320 };
		const set = [
			...generateStylesheet(mode, [], 'shift.css', hues).matchAll(
				/(--shift-hue-[\w-]+):\s*(\d+);/g
			),
		].map((match) => [match[1], Number(match[2])]);
		expect(Object.fromEntries(set)).toEqual(
			Object.fromEntries(Object.entries(hues).map(([name, hue]) => [`--shift-hue-${name}`, hue]))
		);
		for (const [name] of set) expect(core).toContain(`${name}:`);
	});

	if (mode === 'hybrid') {
		test('imports detected frameworks into the legacy layer, relative to the stylesheet', () => {
			expect(commented).toEqual(['@import "../legacy/bootstrap.min.css" layer(legacy);']);
			const atRoot = generateStylesheet(mode, [bootstrap], 'shift.css');
			expect(parse(atRoot).commented).toEqual([
				'@import "./src/legacy/bootstrap.min.css" layer(legacy);',
			]);
		});
	}
});

describe.each([
	'packages/cli/README.md',
	'apps/docs/src/content/docs/getting-started/migration.mdx',
])('%s', (path) => {
	const text = readFileSync(join(import.meta.dir, '../../..', path), 'utf-8');
	const blocks = (lang: string) =>
		[...text.matchAll(new RegExp(`\`\`\`${lang}\\n([\\s\\S]*?)\`\`\``, 'g'))].map(
			(match) => match[1] as string
		);

	test('shows the stylesheets init writes, exactly', () => {
		// The hybrid example: Bootstrap found next to the default stylesheet
		const detected = {
			file: { relativePath: 'src/styles/bootstrap.min.css' },
		} as DetectedFramework;
		const shown = blocks('css').filter((block) => block.includes('Initialized by shift-css init'));
		expect(shown).toEqual([
			generateStylesheet('greenfield'),
			generateStylesheet('hybrid', [detected]),
		]);
	});

	test('shows the config init writes', () => {
		const shown = blocks('json').map((block) => JSON.parse(block));
		expect(shown).toContainEqual(generateConfig());
	});
});
