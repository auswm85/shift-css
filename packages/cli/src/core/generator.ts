/**
 * Code Generator
 * Creates shift.config.json and scaffolds stylesheets
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix, sep } from 'node:path';
import {
	type ArchitectureMode,
	DEFAULT_CONFIG,
	type DetectedFramework,
	type ShiftConfig,
} from '../types.ts';

/** Shift CSS layer order, as @shift-css/core declares it (lowest priority first) */
const SHIFT_LAYERS = 'shift.reset, shift.tokens, shift.core, shift.utils';

/**
 * Generate the layer order declaration based on architecture mode
 */
export function generateLayerOrder(mode: ArchitectureMode): string {
	if (mode === 'hybrid') {
		return `@layer legacy, ${SHIFT_LAYERS};`;
	}
	return `@layer ${SHIFT_LAYERS};`;
}

/**
 * Generate config file content
 */
export function generateConfig(options: Partial<ShiftConfig> = {}): ShiftConfig {
	return {
		...DEFAULT_CONFIG,
		...options,
		hues: {
			...DEFAULT_CONFIG.hues,
			...options.hues,
		},
		paths: {
			...DEFAULT_CONFIG.paths,
			...options.paths,
		},
	};
}

/**
 * Generate stylesheet content based on architecture mode
 */
export function generateStylesheet(
	mode: ArchitectureMode,
	detectedFrameworks: DetectedFramework[] = [],
	/** Where the stylesheet will be written, relative to the project root */
	stylesheetPath: string = DEFAULT_CONFIG.paths.stylesheet,
	hues: ShiftConfig['hues'] = DEFAULT_CONFIG.hues
): string {
	const lines: string[] = [];

	// Header comment
	lines.push('/**');
	lines.push(' * Shift CSS Entry Point');
	lines.push(' * Initialized by shift-css init');
	lines.push(' *');
	lines.push(' * Layer order (lowest → highest priority):');
	const layers = [
		...(mode === 'hybrid' ? ['legacy       - Your existing frameworks'] : []),
		'shift.reset  - Modern reset and base styles',
		'shift.tokens - Design tokens (colors, spacing, typography)',
		'shift.core   - UI components',
		'shift.utils  - Utility attributes and classes',
		'(unlayered)  - Your custom styles (always win)',
	];
	layers.forEach((layer, i) => {
		lines.push(` * ${i + 1}. ${layer}`);
	});
	lines.push(' */');
	lines.push('');

	// Layer order declaration
	lines.push(generateLayerOrder(mode));
	lines.push('');

	// Legacy imports go in the lowest layer. @import must come before every other rule,
	// so they are imported with layer(legacy) rather than inside an @layer block.
	if (mode === 'hybrid') {
		lines.push('/* Your existing CSS, in the legacy layer: uncomment and adjust the paths */');
		// @import paths resolve from the stylesheet's folder, not the project root
		const fromStylesheet = (path: string) => {
			const toPosix = (value: string) => value.split(sep).join('/');
			const relative = posix.relative(posix.dirname(toPosix(stylesheetPath)), toPosix(path));
			return /^\.\.?\//.test(relative) ? relative : `./${relative}`;
		};
		const files =
			detectedFrameworks.length > 0
				? detectedFrameworks.map((fw) => fromStylesheet(fw.file.relativePath))
				: ['your-existing-framework.css'];
		for (const file of files) {
			lines.push(`/* @import "${file}" layer(legacy); */`);
		}
		lines.push('');
	}

	lines.push('@import "@shift-css/core";');
	lines.push('');

	lines.push('/* Your brand colors: every palette is generated from these hues */');
	lines.push(':root {');
	for (const [name, hue] of Object.entries(hues)) lines.push(`  --shift-hue-${name}: ${hue};`);
	lines.push('}');
	lines.push('');

	lines.push('/* Your custom styles below */');
	lines.push('');

	return lines.join('\n');
}

/**
 * Write config file to disk
 */
export async function writeConfig(rootDir: string, config: ShiftConfig): Promise<string> {
	const configPath = join(rootDir, 'shift.config.json');
	const content = JSON.stringify(config, null, '\t');
	await writeFile(configPath, `${content}\n`, 'utf-8');
	return configPath;
}

/**
 * Write stylesheet to disk
 */
export async function writeStylesheet(
	rootDir: string,
	relativePath: string,
	content: string
): Promise<string> {
	const fullPath = join(rootDir, relativePath);
	const dir = dirname(fullPath);

	// Create directory if it doesn't exist
	await mkdir(dir, { recursive: true });
	await writeFile(fullPath, content, 'utf-8');

	return fullPath;
}

/**
 * Check if config file already exists
 */
export async function configExists(rootDir: string): Promise<boolean> {
	try {
		await readFile(join(rootDir, 'shift.config.json'), 'utf-8');
		return true;
	} catch {
		return false;
	}
}

/**
 * Read existing config file
 */
export async function readConfig(rootDir: string): Promise<ShiftConfig | null> {
	try {
		const content = await readFile(join(rootDir, 'shift.config.json'), 'utf-8');
		return JSON.parse(content) as ShiftConfig;
	} catch {
		return null;
	}
}

/**
 * Check if stylesheet already exists
 */
export async function stylesheetExists(rootDir: string, relativePath: string): Promise<boolean> {
	try {
		await readFile(join(rootDir, relativePath), 'utf-8');
		return true;
	} catch {
		return false;
	}
}
