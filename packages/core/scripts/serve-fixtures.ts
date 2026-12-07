/**
 * Shift CSS - Test Fixture Server
 *
 * Simple static server for serving test fixtures during E2E testing.
 */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BunPlugin } from 'bun';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '../tests/e2e/fixtures');
const DIST_DIR = join(__dirname, '../dist');

const PORT = 3333;

/** Compiles single-file components for the template rendering tests */
const vuePlugin: BunPlugin = {
	name: 'vue',
	setup(build) {
		build.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
			const { compileScript, parse } = await import('vue/compiler-sfc');
			const { descriptor } = parse(await Bun.file(path).text(), { filename: path });
			const { content } = compileScript(descriptor, { id: path, inlineTemplate: true });
			return { contents: content, loader: 'ts' };
		});
	},
};

const MIME_TYPES: Record<string, string> = {
	'.html': 'text/html',
	'.css': 'text/css',
	'.js': 'application/javascript',
	'.json': 'application/json',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
};

const server = Bun.serve({
	port: PORT,
	async fetch(req) {
		const url = new URL(req.url);
		let pathname = url.pathname;

		// Default to index.html
		if (pathname === '/') {
			pathname = '/index.html';
		}

		// /templates/<framework>.js: the entry in fixtures/templates, bundled
		const entry = pathname.match(/^\/templates\/(\w+)\.js$/);
		if (entry) {
			const result = await Bun.build({
				entrypoints: [join(FIXTURES_DIR, 'templates', `${entry[1]}.ts`)],
				target: 'browser',
				plugins: [vuePlugin],
				define: {
					__VUE_OPTIONS_API__: 'true',
					__VUE_PROD_DEVTOOLS__: 'false',
					__VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
				},
			}).catch((error: unknown) => ({ success: false as const, logs: [error] }));
			const [output] = result.success ? result.outputs : [];
			if (!output) return new Response(result.logs.join('\n'), { status: 500 });
			return new Response(await output.text(), {
				headers: { 'Content-Type': MIME_TYPES['.js'] as string },
			});
		}

		// Route /dist/* to the dist directory
		if (pathname.startsWith('/dist/')) {
			const filePath = join(DIST_DIR, pathname.replace('/dist/', ''));
			const file = Bun.file(filePath);

			if (await file.exists()) {
				const ext = pathname.substring(pathname.lastIndexOf('.'));
				return new Response(file, {
					headers: {
						'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
					},
				});
			}
		}

		// Otherwise serve from fixtures directory
		const filePath = join(FIXTURES_DIR, pathname);
		const file = Bun.file(filePath);

		if (await file.exists()) {
			const ext = pathname.substring(pathname.lastIndexOf('.'));
			return new Response(file, {
				headers: {
					'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
				},
			});
		}

		return new Response('Not Found', { status: 404 });
	},
});

console.log(`Test fixture server running at http://localhost:${server.port}`);
