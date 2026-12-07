/**
 * Shift CSS - OKLCH Color Generator
 *
 * Generates CSS custom properties from token definitions.
 * Uses OKLCH color space for perceptually uniform color scales.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOKENS_DIR = join(__dirname, '../tokens');
const OUTPUT_DIR = join(__dirname, '../src/tokens');

interface ColorToken {
	value: string;
	type?: string;
	description?: string;
}

interface ColorTokens {
	color: {
		seed: Record<string, ColorToken>;
		lightness: Record<string, ColorToken>;
		chroma: {
			vivid: Record<string, ColorToken>;
			neutral: Record<string, ColorToken>;
		};
	};
}

interface SemanticToken {
	light: ColorToken;
	dark: ColorToken;
	description?: string;
}

interface SemanticTokens {
	semantic: Record<string, Record<string, SemanticToken>>;
}

interface SpacingTokens {
	spacing: Record<string, ColorToken>;
	radius: Record<string, ColorToken>;
}

function loadJson<T>(filename: string): T {
	const filepath = join(TOKENS_DIR, filename);
	const content = readFileSync(filepath, 'utf-8');
	return JSON.parse(content) as T;
}

function generateSeedHueVariables(seeds: Record<string, ColorToken>): string[] {
	const lines: string[] = ['    /* SEED HUE CUSTOMIZATION POINTS */'];

	for (const [name, token] of Object.entries(seeds)) {
		lines.push(`    --shift-hue-${name}: ${token.value};`);
	}

	return lines;
}

function generateColorScale(
	scaleName: string,
	hueName: string,
	lightness: Record<string, ColorToken>,
	chroma: Record<string, ColorToken>,
	_isNeutral: boolean = false
): string[] {
	const lines: string[] = [``, `    /* ${scaleName.toUpperCase()} SCALE */`];
	const hueVar = `var(--shift-hue-${hueName})`;

	for (const step of Object.keys(lightness)) {
		const l = lightness[step]?.value;
		const c = chroma[step]?.value;

		if (l !== undefined && c !== undefined) {
			const varName = `--s-${scaleName}-${step}`;
			lines.push(`    ${varName}: oklch(${l} ${c} ${hueVar});`);
		}
	}

	return lines;
}

function generateSemanticTokens(semantic: SemanticTokens['semantic']): string[] {
	const lines: string[] = ['', '    /* SEMANTIC TOKENS with light-dark() */'];

	for (const [category, tokens] of Object.entries(semantic)) {
		lines.push(``, `    /* ${category.toUpperCase()} */`);

		for (const [name, token] of Object.entries(tokens)) {
			const varName = `--s-${category}-${camelToKebab(name)}`;

			// Convert token references to CSS variable references
			const lightValue = resolveTokenReference(token.light.value);
			const darkValue = resolveTokenReference(token.dark.value);

			lines.push(`    ${varName}: light-dark(${lightValue}, ${darkValue});`);
		}
	}

	return lines;
}

function resolveTokenReference(value: string): string {
	// Convert {color.primary.500} to var(--s-primary-500)
	const match = value.match(/^\{(.+)\}$/);
	if (match?.[1]) {
		// Remove 'color.' prefix and convert dots to dashes
		const path = match[1].replace(/^color\./, '').replace(/\./g, '-');
		return `var(--s-${path})`;
	}
	return value;
}

function camelToKebab(str: string): string {
	return str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
}

function generateSpacingTokens(spacing: SpacingTokens): string[] {
	const lines: string[] = ['', '    /* SPACING SCALE */'];

	for (const [step, token] of Object.entries(spacing.spacing)) {
		const varName = `--s-space-${step.replace('.', '_')}`;
		lines.push(`    ${varName}: ${token.value};`);
	}

	lines.push('', '    /* BORDER RADIUS */');

	for (const [name, token] of Object.entries(spacing.radius)) {
		const varName = `--s-radius-${name}`;
		lines.push(`    ${varName}: ${token.value};`);
	}

	return lines;
}

function generateTypographyTokens(): string[] {
	return [
		'',
		'    /* TYPOGRAPHY */',
		'    --s-font-sans: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";',
		'    --s-font-serif: ui-serif, Georgia, Cambria, "Times New Roman", Times, serif;',
		'    --s-font-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;',
		'',
		'    /* FONT SIZES (fluid) */',
		'    --s-text-xs: clamp(0.6875rem, 0.625rem + 0.25vi, 0.75rem);',
		'    --s-text-sm: clamp(0.8125rem, 0.75rem + 0.25vi, 0.875rem);',
		'    --s-text-base: clamp(0.9375rem, 0.875rem + 0.25vi, 1rem);',
		'    --s-text-lg: clamp(1.0625rem, 1rem + 0.25vi, 1.125rem);',
		'    --s-text-xl: clamp(1.1875rem, 1.0625rem + 0.5vi, 1.25rem);',
		'    --s-text-2xl: clamp(1.4375rem, 1.25rem + 0.75vi, 1.5rem);',
		'    --s-text-3xl: clamp(1.75rem, 1.5rem + 1vi, 1.875rem);',
		'    --s-text-4xl: clamp(2.125rem, 1.75rem + 1.5vi, 2.25rem);',
		'    --s-text-5xl: clamp(2.75rem, 2.25rem + 2vi, 3rem);',
		'',
		'    /* LINE HEIGHTS */',
		'    --s-leading-none: 1;',
		'    --s-leading-tight: 1.25;',
		'    --s-leading-snug: 1.375;',
		'    --s-leading-normal: 1.5;',
		'    --s-leading-relaxed: 1.625;',
		'    --s-leading-loose: 2;',
		'',
		'    /* FONT WEIGHTS */',
		'    --s-font-thin: 100;',
		'    --s-font-extralight: 200;',
		'    --s-font-light: 300;',
		'    --s-font-normal: 400;',
		'    --s-font-medium: 500;',
		'    --s-font-semibold: 600;',
		'    --s-font-bold: 700;',
		'    --s-font-extrabold: 800;',
		'    --s-font-black: 900;',
		'',
		'    /* LETTER SPACING */',
		'    --s-tracking-tighter: -0.05em;',
		'    --s-tracking-tight: -0.025em;',
		'    --s-tracking-normal: 0;',
		'    --s-tracking-wide: 0.025em;',
		'    --s-tracking-wider: 0.05em;',
		'    --s-tracking-widest: 0.1em;',
	];
}

function generateTransitionTokens(): string[] {
	return [
		'',
		'    /* TRANSITIONS */',
		'    --s-duration-75: 75ms;',
		'    --s-duration-100: 100ms;',
		'    --s-duration-150: 150ms;',
		'    --s-duration-200: 200ms;',
		'    --s-duration-300: 300ms;',
		'    --s-duration-500: 500ms;',
		'    --s-duration-700: 700ms;',
		'    --s-duration-1000: 1000ms;',
		'',
		'    /* EASING */',
		'    --s-ease-linear: linear;',
		'    --s-ease-in: cubic-bezier(0.4, 0, 1, 1);',
		'    --s-ease-out: cubic-bezier(0, 0, 0.2, 1);',
		'    --s-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);',
		'    --s-ease-bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55);',
	];
}

function generateShadowTokens(): string[] {
	return [
		'',
		'    /* SHADOWS */',
		'    --s-shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);',
		'    --s-shadow-base: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);',
		'    --s-shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);',
		'    --s-shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);',
		'    --s-shadow-xl: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);',
		'    --s-shadow-2xl: 0 25px 50px -12px rgb(0 0 0 / 0.25);',
		'    --s-shadow-inner: inset 0 2px 4px 0 rgb(0 0 0 / 0.05);',
		'    --s-shadow-none: 0 0 #0000;',
	];
}

export function generateTokensCSS(): string {
	const colors = loadJson<ColorTokens>('colors.json');
	const semantic = loadJson<SemanticTokens>('semantic.json');
	const spacing = loadJson<SpacingTokens>('spacing.json');

	const lines: string[] = [
		'/**',
		' * Shift CSS - Design Tokens',
		' * Auto-generated from tokens/*.json',
		' * DO NOT EDIT DIRECTLY',
		' */',
		'',
		'@layer shift.tokens {',
		'  :root {',
		'    color-scheme: light dark;',
		'',
	];

	// Seed hue customization points
	lines.push(...generateSeedHueVariables(colors.color.seed));

	// Generate color scales for each seed
	const colorScales = ['primary', 'secondary', 'accent', 'success', 'warning', 'danger'];

	for (const scale of colorScales) {
		lines.push(
			...generateColorScale(scale, scale, colors.color.lightness, colors.color.chroma.vivid)
		);
	}

	// Generate neutral scale (brand-tinted grays)
	lines.push(
		...generateColorScale(
			'neutral',
			'neutral',
			colors.color.lightness,
			colors.color.chroma.neutral,
			true
		)
	);

	// Semantic tokens
	lines.push(...generateSemanticTokens(semantic.semantic));

	// Spacing tokens
	lines.push(...generateSpacingTokens(spacing));

	// Typography tokens
	lines.push(...generateTypographyTokens());

	// Transition tokens
	lines.push(...generateTransitionTokens());

	// Shadow tokens
	lines.push(...generateShadowTokens());

	lines.push('  }', '}', '');

	return lines.join('\n');
}

function main(): void {
	console.log('Generating Shift CSS tokens...');

	// Ensure output directory exists
	mkdirSync(OUTPUT_DIR, { recursive: true });

	// Generate tokens CSS
	const css = generateTokensCSS();
	const outputPath = join(OUTPUT_DIR, 'tokens.css');
	writeFileSync(outputPath, css, 'utf-8');

	console.log(`✓ Generated ${outputPath}`);
	console.log('Token generation complete!');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main();
}
