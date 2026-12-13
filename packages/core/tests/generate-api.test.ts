import { describe, expect, test } from 'bun:test';
import {
	type ApiConfig,
	buildApi,
	CONFIG,
	generateApi,
	readApiSources,
	renderPackageJson,
	renderRegistry,
} from '../scripts/generate-api.ts';

const sources = readApiSources();
const withCss = (path: string, css: string) => ({
	...sources,
	css: { ...sources.css, [path]: `${sources.css[path] ?? ''}\n${css}\n` },
});
const memberType = (api: ReturnType<typeof buildApi>, attribute: string) =>
	api.members.find((member) => member.attribute === attribute)?.type;
const aliasType = (api: ReturnType<typeof buildApi>, name: string) =>
	api.aliases.find((alias) => alias.name === name)?.type;

const config = (overrides: Partial<ApiConfig>): ApiConfig => ({
	aliases: {},
	docs: {},
	defaults: {},
	singleToken: [],
	...overrides,
});

describe('generated from the CSS', () => {
	test('a new value selector reaches its named type', () => {
		const api = buildApi(withCss('components/button.css', '[s-btn="info"] {}').css);
		expect(aliasType(api, 'ShiftButtonVariant')).toContain("'info'");
		expect(memberType(api, 's-btn')).toBe('ShiftButtonVariant | ShiftBooleanAttr');
	});

	test('a new attribute reaches ShiftAttributes and its component in the registry', () => {
		const { css, registryJson } = withCss('components/button.css', '[s-btn-badge="dot"] {}');
		const api = buildApi(css);
		expect(memberType(api, 's-btn-badge')).toBe("'dot'");
		const registry = JSON.parse(renderRegistry(registryJson, api));
		expect(registry.components.button.attributes.at(-1)).toBe('s-btn-badge');
		expect(registry.components.button.attributes[0]).toBe('s-btn');
	});

	test('a new component file gets an export, a registry entry and types', () => {
		const { css, registryJson, packageJson, typeFiles } = withCss(
			'components/foo.css',
			'[s-foo] {}\n[s-foo="bar"] {}\n[s-foo] [s-foo-item] {}'
		);
		const api = buildApi(css);
		expect(memberType(api, 's-foo')).toBe("'bar' | ShiftBooleanAttr");
		expect(memberType(api, 's-foo-item')).toBe('ShiftBooleanAttr');
		expect(JSON.parse(renderPackageJson(packageJson, api, typeFiles)).exports).toMatchObject({
			'./components/foo': './dist/components/foo.css',
		});
		// An empty description fails the registry test, so the author fills it in
		expect(JSON.parse(renderRegistry(registryJson, api)).components.foo).toEqual({
			name: 'foo',
			description: '',
			files: { css: 'components/foo.css' },
			dependencies: [],
			registryDependencies: [],
			attributes: ['s-foo', 's-foo-item'],
		});
	});

	test('a removed utility file loses its export', () => {
		const css = { ...sources.css };
		delete css['utils/spacing.css'];
		const exports = JSON.parse(
			renderPackageJson(sources.packageJson, buildApi(css), sources.typeFiles)
		).exports;
		expect(exports['./utils/spacing']).toBeUndefined();
		expect(exports['./utils/scroll']).toBe('./dist/utils/scroll.css');
	});

	test('defaults, free text, ~= lists and shared attributes', () => {
		const api = buildApi(sources.css);
		expect(aliasType(api, 'ShiftTooltipPosition')?.startsWith("'top'")).toBe(true);
		expect(memberType(api, 's-tooltip')).toBe('string');
		const slots = (count: number) =>
			Array(count)
				.fill('$' + '{ShiftBreakpoint}')
				.join(' ');
		expect(aliasType(api, 'ShiftBreakpointList')).toBe(
			['ShiftBreakpoint', ...[2, 3, 4].map((count) => `\`${slots(count)}\``)].join(' | ')
		);
		expect(memberType(api, 's-show-on')).toBe('ShiftBreakpoint');
		expect(memberType(api, 's-position')).toBe('ShiftModalPosition | ShiftPosition');
		expect(memberType(api, 's-select')).toBe('ShiftSelect | ShiftBooleanAttr');
		expect(aliasType(api, 'ShiftSizeExtended')).toBe("ShiftSize | 'full'");
		const names = api.aliases.map((alias) => alias.name);
		expect(names.indexOf('ShiftSize')).toBeLessThan(names.indexOf('ShiftSizeExtended'));
	});

	test('output is formatted and stable', () => {
		const once = generateApi(sources);
		expect(generateApi({ ...sources, packageJson: once['package.json'] as string })).toEqual(once);
	});
});

describe('config errors name the fix', () => {
	const css = { 'utils/x.css': '[s-a="1"] {}\n[s-b="2"] {}\n[s-l~="p"] {}\n[s-l~="q"] {}' };

	test('a ~= list attribute needs a list type', () => {
		expect(() => buildApi(css, config({}))).toThrow('s-l takes space-separated values');
	});

	test('a type for an attribute the CSS no longer styles', () => {
		const aliases = { List: { attribute: 's-gone', description: '' } };
		expect(() => buildApi(css, config({ aliases }))).toThrow('no CSS styles s-gone');
	});

	test('one type for attributes with different values', () => {
		const aliases = {
			Item: { values: ['p', 'q'], description: '' },
			List: { attribute: 's-l', listOf: 'Item', description: '' },
			Both: { attribute: ['s-a', 's-b'], description: '' },
		};
		expect(() => buildApi(css, config({ aliases }))).toThrow('style different values');
	});

	test('a list whose item type has other values', () => {
		const aliases = {
			Item: { values: ['p'], description: '' },
			List: { attribute: 's-l', listOf: 'Item', description: '' },
		};
		expect(() => buildApi(css, config({ aliases }))).toThrow('but Item is p');
	});

	test('a base type with values the attribute lacks', () => {
		const aliases = {
			Item: { values: ['p', 'q'], description: '' },
			List: { attribute: 's-l', listOf: 'Item', description: '' },
			Base: { values: ['1', '9'], description: '' },
			A: { attribute: 's-a', extends: 'Base', description: '' },
		};
		expect(() => buildApi(css, config({ aliases }))).toThrow('9 not styled by s-a');
	});

	test('docs for an attribute the CSS no longer styles', () => {
		const aliases = {
			Item: { values: ['p', 'q'], description: '' },
			List: { attribute: 's-l', listOf: 'Item', description: '' },
		};
		const docs = { 's-gone': 'x' };
		expect(() => buildApi(css, config({ aliases, docs }))).toThrow('ATTRIBUTE_DOCS');
	});

	test('the real config matches the CSS', () => {
		expect(() => buildApi(sources.css, CONFIG)).not.toThrow();
	});
});
