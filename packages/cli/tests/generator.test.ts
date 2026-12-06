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
/** The layer order @shift-css/core declares */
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
		const statements = uncommented.match(/@[a-z]+[^;{]*[;{]/g) ?? [];
		const firstOther = statements.findIndex(
			(statement) => !/^@(import|layer)[^{]*;$/.test(statement)
		);
		const lastImport = statements
			.map((statement) => statement.startsWith('@import'))
			.lastIndexOf(true);
		expect(firstOther === -1 || lastImport < firstOther).toBe(true);
		expect(uncommented).not.toMatch(/@layer\s+[\w.-]+\s*\{/);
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
