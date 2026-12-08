// Serves the tests' pages with Vite (which turns their TypeScript into
// script on the way) and opens Chrome on them, at an iPhone 17 Pro's size.
import { createReadStream, existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
/**
 * Apple's own symbols, which the pixel tests draw to be compared with
 * Apple's bar. They are licensed for Apple's platforms and are not this
 * package's to carry: each tester renders their own into `tests/symbols/`
 * (`README.md` here says how), and they are served as `/symbols/<name>.png`.
 */
const SYMBOLS = path.join(here, 'symbols');

/** Icons of the package's own, served in the symbols' place where there are none. */
const STAND_INS = {
	'globe.europe.africa.fill': 'home',
	'calendar.badge.checkmark': 'search',
	target: 'heart',
	gear: 'person'
};

/** Whether Apple's symbols are here: without them nothing can be compared with Apple's pixels. */
export const hasSymbols = Object.keys(STAND_INS).every((name) =>
	existsSync(path.join(SYMBOLS, `${name}@3x.png`))
);

const symbols = {
	name: 'symbols',
	configureServer(vite) {
		vite.middlewares.use((request, response, next) => {
			const name = /^\/symbols\/([\w.]+?)(@3x)?\.png$/.exec(request.url ?? '')?.[1];
			if (!name) return next();
			const [file, type] = hasSymbols
				? [path.join(SYMBOLS, `${name}@3x.png`), 'image/png']
				: [path.join(here, 'icons', `${STAND_INS[name]}.svg`), 'image/svg+xml'];
			createReadStream(file)
				.on('error', () => next())
				.once('open', () => response.setHeader('Content-Type', type))
				.pipe(response);
		});
	}
};

/** The address of a file: under the package as it lies there, elsewhere by its whole path. */
function address(file) {
	const found = path.relative(root, file);
	const outside = found.startsWith('..') || path.isAbsolute(found);
	return outside ? `/@fs${file}` : `/${found.split(path.sep).join('/')}`;
}

/**
 * Starts the server. `base` is the harness (`harness.html`); `page(file)`
 * is the address of any other page, in this package or beside it. More
 * plugins and aliases can be given, for pages that need them.
 */
export async function serve({ plugins = [], alias = {} } = {}) {
	// Each test file is a process of its own with a server of its own: they
	// run side by side, and must not share the folder Vite bundles React into.
	const cacheDir = path.join(root, 'node_modules/.vite', `tests-${process.pid}`);
	const server = await createServer({
		root,
		cacheDir,
		configFile: false,
		logLevel: 'error',
		server: { port: 0, host: '127.0.0.1', strictPort: false },
		appType: 'mpa',
		// Nothing is bundled ahead but React, which is not written as modules.
		optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom', 'react-dom/client'] },
		plugins: [svelte({ configFile: false, compilerOptions: { runes: true } }), symbols, ...plugins],
		resolve: { alias }
	});
	await server.listen();
	const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
	const page = (file) => origin + address(file instanceof URL ? fileURLToPath(file) : file);
	const close = async () => {
		await server.close();
		await rm(cacheDir, { recursive: true, force: true });
	};
	return { base: page(path.join(here, 'harness.html')), page, close };
}

/** Chrome, drawing with the graphics card when `gpu` (the benchmarks), else in software (the same pixels everywhere). */
export async function chrome({ gpu = false, headless = true } = {}) {
	return chromium.launch({
		channel: 'chrome',
		headless,
		args: gpu
			? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist']
			: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
	});
}

export const PHONE = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 };

/** Opens a page of the tests and waits for its first frame. */
export async function open(browser, base, query = {}, options = {}) {
	const context = await browser.newContext({ ...PHONE, ...options });
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await page.goto(`${base}?${new URLSearchParams(query)}`);
	await page.waitForSelector('html[data-ready]', { state: 'attached' });
	return { page, context, errors };
}
