/**
 * Shift CSS - API Generator
 *
 * Writes what the CSS in src/ defines to the files that describe it:
 *   types/attributes.d.ts and types/index.d.ts: ShiftAttributes and the value types
 *   registry/registry.json: components.*.attributes
 *   package.json: exports
 * Type names and descriptions come from scripts/api.config.ts.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	ATTRIBUTE_DOCS,
	DEFAULT_VALUES,
	SINGLE_TOKEN_ATTRIBUTES,
	TYPE_ALIASES,
	type TypeAlias,
} from './api.config.ts';
import { type AttributeValues, type CssApi, parseCssSources } from './css-api.ts';
import { BASE_MODULES } from './layers.ts';

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_DIR = join(ROOT_DIR, '../..');
const SRC_DIR = join(ROOT_DIR, 'src');

export interface ApiConfig {
	aliases: Record<string, TypeAlias>;
	docs: Record<string, string>;
	defaults: Record<string, string[]>;
	singleToken: string[];
}

export const CONFIG: ApiConfig = {
	aliases: TYPE_ALIASES,
	docs: ATTRIBUTE_DOCS,
	defaults: DEFAULT_VALUES,
	singleToken: SINGLE_TOKEN_ATTRIBUTES,
};

export interface ApiSources {
	/** Each CSS file in src/, keyed by its path relative to src/ ('components/button.css') */
	css: Record<string, string>;
	packageJson: string;
	registryJson: string;
	/** The files in types/ */
	typeFiles: string[];
}

export interface ApiMember {
	attribute: string;
	/** The file that styles it first, which ShiftAttributes groups it under */
	file: string;
	type: string;
	doc?: string;
}

export interface Api {
	aliases: { name: string; type: string; description: string }[];
	members: ApiMember[];
	/** The attributes each component's own CSS uses, in order, so the main one is first */
	componentAttributes: Record<string, string[]>;
	components: string[];
	utils: string[];
}

const BOOLEAN_ATTR = 'ShiftBooleanAttr';
const GENERATED_TYPES = ['attributes.d.ts', 'index.d.ts'];

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const unique = <T>(items: T[]) => [...new Set(items)];
const sameSet = (a: string[], b: string[]) =>
	a.length === b.length && new Set([...a, ...b]).size === a.length;
const valuesIn = (values: AttributeValues | undefined) =>
	values ? unique([...values.exact, ...values.tokens]) : [];
const modulesIn = (files: string[], dir: string) =>
	files
		.map((file) => file.match(new RegExp(`^${dir}/([^/]+)\\.css$`))?.[1])
		.filter((name): name is string => name !== undefined);

export function buildApi(css: Record<string, string>, config: ApiConfig = CONFIG): Api {
	const files = Object.keys(css).sort();
	const byFile = new Map<string, CssApi>(
		files.map((file) => [file, parseCssSources([{ file, source: css[file] as string }])])
	);
	const all = parseCssSources(files.map((file) => ({ file, source: css[file] as string })));
	if (all.unsupported.length > 0) {
		throw new Error(
			`Attribute selectors the generator can't read:\n  ${all.unsupported.join('\n  ')}`
		);
	}

	const homes = new Map<string, string>();
	for (const file of files) {
		for (const attribute of (byFile.get(file) as CssApi).attributes.keys()) {
			if (!homes.has(attribute)) homes.set(attribute, file);
		}
	}
	const cssValues = (attribute: string, from?: string) =>
		unique(
			(from ? [from] : files).flatMap((file) =>
				valuesIn(byFile.get(file)?.attributes.get(attribute))
			)
		);
	const valuesOf = (attribute: string) =>
		unique([...(config.defaults[attribute] ?? []), ...cssValues(attribute)]);
	const isList = (attribute: string) => {
		const values = all.attributes.get(attribute) as AttributeValues;
		return (
			values.tokens.size > 0 && values.exact.size === 0 && !config.singleToken.includes(attribute)
		);
	};

	// What each type lists, before any union is built: a list type needs its item's values
	const aliasValues = new Map<string, string[]>();
	for (const [name, alias] of Object.entries(config.aliases)) {
		if (alias.values) {
			if (alias.attribute)
				throw new Error(`TYPE_ALIASES.${name}: give attribute or values, not both`);
			aliasValues.set(name, alias.values);
			continue;
		}
		const attributes = [alias.attribute ?? []].flat();
		if (attributes.length === 0) throw new Error(`TYPE_ALIASES.${name}: give attribute or values`);
		for (const attribute of attributes) {
			if (!all.attributes.has(attribute)) {
				throw new Error(`TYPE_ALIASES.${name}: no CSS styles ${attribute}; remove it`);
			}
			if (all.freeText.has(attribute)) {
				throw new Error(
					`TYPE_ALIASES.${name}: ${attribute} takes any text (attr()), so it has no value type`
				);
			}
			const values = alias.from ? cssValues(attribute, alias.from) : valuesOf(attribute);
			if (values.length === 0) {
				throw new Error(
					`TYPE_ALIASES.${name}: ${attribute} has no values${alias.from ? ` in ${alias.from}` : ''}`
				);
			}
			const previous = aliasValues.get(name);
			if (previous && !sameSet(previous, values)) {
				throw new Error(
					`TYPE_ALIASES.${name}: ${attributes.join(' and ')} style different values (${previous.join(', ')} vs ${values.join(', ')}); give each its own type`
				);
			}
			aliasValues.set(name, previous ?? values);
		}
	}

	const aliasTypes = new Map<string, string>();
	for (const [name, alias] of Object.entries(config.aliases)) {
		const values = aliasValues.get(name) as string[];
		let type = values.map(quote).join(' | ');
		if (alias.extends) {
			const base = aliasValues.get(alias.extends);
			if (!base) throw new Error(`TYPE_ALIASES.${name}: extends unknown type ${alias.extends}`);
			const missing = base.filter((value) => !values.includes(value));
			if (missing.length > 0) {
				throw new Error(
					`TYPE_ALIASES.${alias.extends}: ${missing.join(', ')} not styled by ${alias.attribute}, which ${name} extends it for`
				);
			}
			type = [alias.extends, ...values.filter((value) => !base.includes(value)).map(quote)].join(
				' | '
			);
		}
		if (alias.listOf) {
			const item = aliasValues.get(alias.listOf);
			if (!item) throw new Error(`TYPE_ALIASES.${name}: listOf unknown type ${alias.listOf}`);
			for (const attribute of [alias.attribute ?? []].flat()) {
				if (!isList(attribute)) {
					throw new Error(
						`TYPE_ALIASES.${name}: ${attribute} isn't a ~= list attribute; remove listOf`
					);
				}
			}
			if (!sameSet(item, values)) {
				throw new Error(
					`TYPE_ALIASES.${name}: ${alias.attribute} takes ${values.join(', ')}, but ${alias.listOf} is ${item.join(', ')}`
				);
			}
			type = item
				.map((_, index) =>
					index === 0
						? alias.listOf
						: `\`${Array.from({ length: index + 1 }, () => `\${${alias.listOf}}`).join(' ')}\``
				)
				.join(' | ');
		}
		aliasTypes.set(name, type);
	}

	for (const attribute of Object.keys(config.docs)) {
		if (!all.attributes.has(attribute)) {
			throw new Error(`ATTRIBUTE_DOCS: no CSS styles ${attribute}; remove it`);
		}
	}

	const used: string[] = [];
	const use = (name: string) => {
		if (used.includes(name)) return;
		const alias = config.aliases[name] as TypeAlias;
		if (alias.extends) use(alias.extends);
		if (alias.listOf) use(alias.listOf);
		used.push(name);
	};

	const members: ApiMember[] = [];
	for (const [attribute, file] of homes) {
		const values = all.attributes.get(attribute) as AttributeValues;
		const parts: string[] = [];
		if (all.freeText.has(attribute)) {
			parts.push('string');
		} else {
			const covered = new Set<string>();
			let listed = false;
			for (const [name, alias] of Object.entries(config.aliases)) {
				if (![alias.attribute ?? []].flat().includes(attribute)) continue;
				use(name);
				parts.push(name);
				for (const value of aliasValues.get(name) as string[]) covered.add(value);
				listed ||= alias.listOf !== undefined;
			}
			if (isList(attribute) && !listed) {
				throw new Error(
					`${attribute} takes space-separated values (~=): add a list type for it to TYPE_ALIASES, with listOf`
				);
			}
			parts.push(
				...valuesOf(attribute)
					.filter((value) => !covered.has(value))
					.map(quote)
			);
			if (values.bare) parts.push(BOOLEAN_ATTR);
		}
		members.push({ attribute, file, type: parts.join(' | '), doc: config.docs[attribute] });
	}
	for (const name of Object.keys(config.aliases)) use(name);

	const components = modulesIn(files, 'components');
	return {
		aliases: used.map((name) => ({
			name,
			type: aliasTypes.get(name) as string,
			description: (config.aliases[name] as TypeAlias).description,
		})),
		members,
		componentAttributes: Object.fromEntries(
			components.map((name) => [
				name,
				[...(byFile.get(`components/${name}.css`) as CssApi).attributes.keys()],
			])
		),
		components,
		utils: modulesIn(files, 'utils'),
	};
}

function jsDoc(text: string, indent = ''): string {
	const lines = text.split('\n');
	if (lines.length === 1) return `${indent}/** ${text} */\n`;
	return `${indent}/**\n${lines.map((line) => `${indent} * ${line}`.trimEnd()).join('\n')}\n${indent} */\n`;
}

const GENERATED_NOTE =
	'Generated by scripts/generate-api.ts from the CSS in src/ and scripts/api.config.ts: edit\n * those and run `bun run build`, not this file.';

export function renderAttributesDts(api: Api): string {
	let out = `/**\n * Shift CSS - Attribute Type Definitions\n *\n * ${GENERATED_NOTE}\n */\n\n`;
	out += jsDoc(
		'Boolean attribute type - accepts boolean or empty string for presence-only attributes'
	);
	out += `export type ${BOOLEAN_ATTR} = boolean | '';\n`;
	for (const alias of api.aliases) {
		out += `\n${jsDoc(alias.description)}export type ${alias.name} = ${alias.type};\n`;
	}
	out += `\n${jsDoc('All Shift CSS attributes with their value types.\nBoolean attributes accept `true` or empty string.')}`;
	out += 'export interface ShiftAttributes {\n';
	let file = '';
	for (const member of api.members) {
		if (member.file !== file) {
			out += `${file ? '\n' : ''}\t// ${member.file}\n`;
			file = member.file;
		}
		if (member.doc) out += jsDoc(member.doc, '\t');
		out += `\t'${member.attribute}'?: ${member.type};\n`;
	}
	return `${out}}\n`;
}

export function renderIndexDts(api: Api): string {
	const names = ['ShiftAttributes', BOOLEAN_ATTR, ...api.aliases.map((alias) => alias.name)];
	return `/**\n * Shift CSS - Type Definitions\n *\n * ${GENERATED_NOTE}\n *\n * For framework-specific types, import directly:\n *   - React: "@shift-css/core/types/react"\n *   - Vue:   "@shift-css/core/types/vue"\n */\n\nexport type { ${names.join(', ')} } from './attributes.js';\n`;
}

interface RegistryComponent {
	name: string;
	description: string;
	files: { css: string };
	attributes?: string[];
	[key: string]: unknown;
}

export function renderRegistry(json: string, api: Api): string {
	const registry = JSON.parse(json) as { components?: Record<string, RegistryComponent> };
	const current = registry.components ?? {};
	const components: Record<string, RegistryComponent> = {};
	for (const name of unique([...Object.keys(current), ...api.components]).sort()) {
		const entry = current[name] ?? {
			name,
			description: '',
			files: { css: `components/${name}.css` },
			dependencies: [],
			registryDependencies: [],
		};
		// A component whose CSS is gone keeps its entry; the consistency test reports it
		if (api.components.includes(name)) entry.attributes = api.componentAttributes[name];
		components[name] = entry;
	}
	registry.components = components;
	return `${JSON.stringify(registry, null, 2)}\n`;
}

export function renderPackageJson(json: string, api: Api, typeFiles: string[]): string {
	const pkg = JSON.parse(json) as { exports?: Record<string, unknown> };
	const types = unique([...typeFiles.filter((file) => file.endsWith('.d.ts')), ...GENERATED_TYPES])
		.map((file) => file.slice(0, -'.d.ts'.length))
		.sort((a, b) => (a === 'index' ? -1 : b === 'index' ? 1 : a.localeCompare(b)));
	pkg.exports = {
		'.': { style: './dist/shift.css', default: './dist/shift.css' },
		'./min': './dist/shift.min.css',
		...Object.fromEntries(BASE_MODULES.map(({ name }) => [`./${name}`, `./dist/${name}.css`])),
		...Object.fromEntries(
			api.components.map((name) => [`./components/${name}`, `./dist/components/${name}.css`])
		),
		...Object.fromEntries(api.utils.map((name) => [`./utils/${name}`, `./dist/utils/${name}.css`])),
		...Object.fromEntries(
			types.map((name) => [
				name === 'index' ? './types' : `./types/${name}`,
				`./types/${name}.d.ts`,
			])
		),
		'./registry': './registry/registry.json',
		'./package.json': './package.json',
	};
	return `${JSON.stringify(pkg, null, 2)}\n`;
}

/** Biome is the repo's formatter: lint passes on the output, and diffs stay small */
function format(path: string, content: string): string {
	const biome = createRequire(import.meta.url).resolve('@biomejs/biome/bin/biome');
	try {
		return execFileSync(
			process.execPath,
			[biome, 'check', '--write', `--stdin-file-path=${join(ROOT_DIR, path)}`],
			{ cwd: REPO_DIR, input: content, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
		);
	} catch (error) {
		const stderr = (error as { stderr?: string }).stderr ?? String(error);
		throw new Error(`Biome could not format the generated ${path}:\n${stderr}`);
	}
}

/** The generated files, keyed by path relative to packages/core */
export function generateApi(
	sources: ApiSources,
	config: ApiConfig = CONFIG
): Record<string, string> {
	const api = buildApi(sources.css, config);
	const files: Record<string, string> = {
		'types/attributes.d.ts': renderAttributesDts(api),
		'types/index.d.ts': renderIndexDts(api),
		'registry/registry.json': renderRegistry(sources.registryJson, api),
		'package.json': renderPackageJson(sources.packageJson, api, sources.typeFiles),
	};
	return Object.fromEntries(
		Object.entries(files).map(([path, content]) => [path, format(path, content)])
	);
}

const walk = (dir: string): string[] =>
	readdirSync(dir)
		.filter((name) => !name.startsWith('.'))
		.flatMap((name) => {
			const path = join(dir, name);
			return statSync(path).isDirectory() ? walk(path) : [path];
		});

export function readApiSources(): ApiSources {
	const css = Object.fromEntries(
		walk(SRC_DIR)
			.filter((file) => file.endsWith('.css'))
			.map((file) => [relative(SRC_DIR, file).split(sep).join('/'), readFileSync(file, 'utf8')])
	);
	return {
		css,
		packageJson: readFileSync(join(ROOT_DIR, 'package.json'), 'utf8'),
		registryJson: readFileSync(join(ROOT_DIR, 'registry/registry.json'), 'utf8'),
		typeFiles: readdirSync(join(ROOT_DIR, 'types')),
	};
}

/** Regenerate the files; returns the paths that changed */
export function writeApi(): string[] {
	const changed: string[] = [];
	for (const [path, content] of Object.entries(generateApi(readApiSources()))) {
		const target = join(ROOT_DIR, path);
		if (existsSync(target) && readFileSync(target, 'utf8') === content) continue;
		writeFileSync(target, content);
		changed.push(path);
	}
	return changed;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const changed = writeApi();
	console.log(changed.length > 0 ? `✓ Updated ${changed.join(', ')}` : '✓ API files up to date');
}
