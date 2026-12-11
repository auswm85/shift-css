/**
 * Shift CSS - Build Script
 *
 * Orchestrates the complete build process:
 * 1. Generate tokens from JSON definitions
 * 2. Generate types, registry attributes and exports from the CSS
 * 3. Bundle CSS layers with Lightning CSS, full and minified
 * 4. Build each module for subpath exports
 */

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { browserslistToTargets, bundle } from 'lightningcss';
import { writeApi } from './generate-api.ts';
import { BASE_MODULES, isLayerBlock } from './layers.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, '..');
const SRC_DIR = join(ROOT_DIR, 'src');
const DIST_DIR = join(ROOT_DIR, 'dist');

// Browser targets for cutting-edge 2025 support
// Chrome 131+, Firefox 133+, Safari 18+
const targets = browserslistToTargets(['Chrome >= 131', 'Firefox >= 133', 'Safari >= 18']);

interface BuildOptions {
	watch?: boolean;
	minify?: boolean;
}

function generateTokens(): void {
	console.log('📦 Generating tokens...');

	// Run the token generator as a subprocess
	execSync('tsx scripts/generate-colors.ts', {
		cwd: ROOT_DIR,
		stdio: 'inherit',
	});
}

function bundleCSS(entryPath: string, outputPath: string, minify: boolean = false): void {
	const filename = minify ? 'shift.min.css' : 'shift.css';
	console.log(`📦 Bundling ${filename}...`);

	try {
		const result = bundle({
			filename: entryPath,
			minify,
			sourceMap: !minify,
			targets,
			drafts: {
				customMedia: true,
			},
			// Enable all modern CSS features
			nonStandard: {
				deepSelectorCombinator: true,
			},
		});

		writeFileSync(outputPath, result.code);

		if (result.map && !minify) {
			writeFileSync(`${outputPath}.map`, result.map);
		}

		const size = result.code.length;
		const sizeKB = (size / 1024).toFixed(2);
		console.log(`✓ ${filename} (${sizeKB} KB)`);
	} catch (error) {
		console.error(`✗ Error bundling ${filename}:`, error);
		throw error;
	}
}

const LAYER_OF: Record<string, string> = {
	base: 'shift.reset',
	tokens: 'shift.tokens',
	components: 'shift.core',
	utils: 'shift.utils',
};

function buildIndividualLayers(): void {
	console.log('📦 Building individual layers...');

	// Every .css file in the folder is built; generate-api.ts writes the matching exports
	const listModules = (dir: string) =>
		readdirSync(join(SRC_DIR, dir))
			.filter((file) => file.endsWith('.css'))
			.sort()
			.map((file) => ({ name: file.slice(0, -'.css'.length), path: `${dir}/${file}` }));
	const components = listModules('components');
	const utils = listModules('utils');

	// Create subdirectories
	mkdirSync(join(DIST_DIR, 'components'), { recursive: true });
	mkdirSync(join(DIST_DIR, 'utils'), { recursive: true });

	// Build all modules
	const allModules = [
		...BASE_MODULES.map((module) => ({ ...module, outputDir: '' })),
		...components.map((c) => ({ ...c, outputDir: 'components/' })),
		...utils.map((u) => ({ ...u, outputDir: 'utils/' })),
	];

	const failures: string[] = [];

	for (const module of allModules) {
		const inputPath = join(SRC_DIR, module.path);
		const outputPath = join(DIST_DIR, `${module.outputDir}${module.name}.css`);

		if (!existsSync(inputPath)) {
			console.error(`  ✗ ${module.path} not found`);
			failures.push(module.path);
			continue;
		}

		try {
			const result = bundle({
				filename: inputPath,
				minify: false,
				sourceMap: false,
				targets,
			});

			// Same layers as the full bundle, so user CSS still wins without !important
			const layer = LAYER_OF[module.path.split('/')[0] as string] as string;
			const code = new TextDecoder().decode(result.code);
			const layered = isLayerBlock(code, layer) ? code : `@layer ${layer} {\n${code}}\n`;
			const output = `@layer ${Object.values(LAYER_OF).join(', ')};\n\n${layered}`;
			writeFileSync(outputPath, output);
			const sizeKB = (output.length / 1024).toFixed(2);
			console.log(`  ✓ ${module.outputDir}${module.name}.css (${sizeKB} KB)`);
		} catch (error) {
			console.error(`  ✗ Error building ${module.name}:`, error);
			failures.push(module.path);
		}
	}

	if (failures.length > 0) {
		throw new Error(`Failed to build ${failures.length} module(s): ${failures.join(', ')}`);
	}
}

function build(_options: BuildOptions = {}): void {
	const startTime = Date.now();
	console.log('\n🚀 Shift CSS Build\n');

	// Ensure dist directory exists
	mkdirSync(DIST_DIR, { recursive: true });

	// Step 1: Generate tokens
	generateTokens();

	// Step 2: Types, registry attributes and exports from the CSS
	console.log('📦 Generating API files...');
	const changed = writeApi();
	console.log(changed.length > 0 ? `✓ Updated ${changed.join(', ')}` : '✓ API files up to date');

	// Step 3: Bundle main CSS
	const entryPath = join(SRC_DIR, 'index.css');

	if (!existsSync(entryPath)) {
		console.error(`✗ Entry file not found: ${entryPath}`);
		console.log('  Creating placeholder...');
		mkdirSync(SRC_DIR, { recursive: true });
		writeFileSync(entryPath, '/* Shift CSS Entry - layers will be imported here */\n');
	}

	// Bundle unminified version
	bundleCSS(entryPath, join(DIST_DIR, 'shift.css'), false);

	// Bundle minified version
	bundleCSS(entryPath, join(DIST_DIR, 'shift.min.css'), true);

	// Step 4: Build individual layers for subpath exports
	buildIndividualLayers();

	const duration = Date.now() - startTime;
	console.log(`\n✨ Build complete in ${duration}ms\n`);

	// Calculate total size
	const minifiedPath = join(DIST_DIR, 'shift.min.css');
	if (existsSync(minifiedPath)) {
		const content = readFileSync(minifiedPath);
		const gzipSize = gzipSync(content).length;
		console.log(`📊 Bundle size: ${(content.length / 1024).toFixed(2)} KB`);
		console.log(`📊 Gzipped: ${(gzipSize / 1024).toFixed(2)} KB`);
	}
}

function watchMode(): void {
	console.log('👀 Watching for changes...\n');

	// Keep watching after a failed build; the error is already logged
	const rebuild = () => {
		try {
			build();
		} catch (error) {
			console.error(`\n✗ Build failed: ${error instanceof Error ? error.message : error}\n`);
		}
	};

	// Initial build
	rebuild();

	// Watch src directory. Every build regenerates src/tokens/tokens.css, so reacting to it
	// would rebuild forever; token changes are picked up from tokens/*.json below.
	const generatedTokens = join('tokens', 'tokens.css');
	watch(SRC_DIR, { recursive: true }, (_event, filename) => {
		if (filename?.endsWith('.css') && filename !== generatedTokens) {
			console.log(`\n🔄 ${filename} changed, rebuilding...`);
			rebuild();
		}
	});

	// Watch tokens directory
	const tokensDir = join(ROOT_DIR, 'tokens');
	if (existsSync(tokensDir)) {
		watch(tokensDir, { recursive: true }, (_event, filename) => {
			if (filename?.endsWith('.json')) {
				console.log(`\n🔄 Token ${filename} changed, rebuilding...`);
				rebuild();
			}
		});
	}

	// Keep process running
	process.on('SIGINT', () => {
		console.log('\n👋 Stopping watch mode...');
		process.exit(0);
	});
}

// CLI handling
const args = process.argv.slice(2);
const isWatch = args.includes('--watch') || args.includes('-w');

if (isWatch) {
	watchMode();
} else {
	build();
}
