// The package as it is published: built (`scripts/build.mjs`), and the
// same pages opened on what was built in place of the sources.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve, chrome, open } from './serve.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

let server;
let browser;
before(async () => {
	execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'inherit' });
	// Every `../src/<file>.ts` a page asks for is `dist/<file>.js`.
	server = await serve({
		alias: [{ find: /^\.\.\/src\/(.+)\.ts$/, replacement: `${root}dist/$1.js` }]
	});
	browser = await chrome();
});
after(async () => {
	await browser?.close();
	await server?.close();
});

for (const [name, file] of [
	['any page', './demo.html'],
	['Svelte', './svelte.html'],
	['React', './react.html']
]) {
	test(`built, the bar is glass drawn by its worker: ${name}`, async () => {
		const { page, context, errors } = await open(
			browser,
			server.page(new URL(file, import.meta.url))
		);
		const seen = await page.evaluate(() => ({
			glass: document.querySelector('nav').dataset.liquidGlass,
			tabs: document.querySelectorAll('nav .liquid-glass-tab').length,
			scripts: performance
				.getEntriesByType('resource')
				.map((entry) => new URL(entry.name).pathname)
				.filter((path) => /\/(src|dist)\//.test(path))
		}));
		assert.equal(seen.glass, 'on');
		assert.equal(seen.tabs, 4);
		assert.ok(seen.scripts.length > 0, 'the page loaded the package');
		assert.deepEqual(
			seen.scripts.filter((path) => path.includes('/src/')),
			[],
			'nothing came from the sources'
		);
		if (file === './demo.html') {
			assert.equal(await page.evaluate(() => window.glass.mode), 'worker');
		}
		assert.deepEqual(errors, []);
		await context.close();
	});
}
