// The Svelte and the React components: each is the same bar, made once and kept.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, chrome, open } from './serve.mjs';

let server;
let browser;
before(async () => {
	server = await serve();
	browser = await chrome();
});
after(async () => {
	await browser?.close();
	await server?.close();
});

const BAR = { left: 21, top: 874 - 21 - 62, width: 360, height: 62 };
const tab = (index) => BAR.left + 9 + ((BAR.width - 18) / 4) * (index + 0.5);
const Y = BAR.top + BAR.height / 2;

const seen = (page) =>
	page.evaluate(() => ({
		bars: document.querySelectorAll('nav.liquid-glass-tab-bar').length,
		canvases: document.querySelectorAll('nav canvas').length,
		kept: window.made.at(-1) === document.querySelector('nav canvas'),
		mine: document.querySelector('nav')?.className,
		label: document.querySelector('nav')?.getAttribute('aria-label'),
		glass: document.querySelector('nav')?.dataset.liquidGlass,
		names: [...document.querySelectorAll('nav .liquid-glass-tab')].map((link) => link.textContent),
		current: [...document.querySelectorAll('nav .liquid-glass-tab')].findIndex((link) =>
			link.hasAttribute('aria-current')
		)
	}));

// Strict mode makes React's bar twice: the first is taken away whole.
for (const [name, file, first] of [
	['Svelte', './svelte.html', 1],
	['React', './react.html', 2]
]) {
	test(`${name}: the component is the bar, made once and kept as its properties change`, async () => {
		const { page, context, errors } = await open(
			browser,
			server.page(new URL(file, import.meta.url))
		);
		const made = () => page.evaluate(() => window.made.length);
		assert.deepEqual(await seen(page), {
			bars: 1,
			canvases: 1,
			kept: true,
			mine: 'liquid-glass-tab-bar mine',
			label: 'Sections',
			glass: 'on',
			names: ['Home', 'Search', 'Saved', 'Profile'],
			current: 0
		});
		assert.equal(await made(), first);

		await page.mouse.click(tab(2), Y);
		await page.waitForFunction(() => window.selected.length === 1);
		assert.deepEqual(await page.evaluate(() => window.selected), [2]);
		assert.equal((await seen(page)).current, 2);

		await page.evaluate(() => window.select(1));
		await page.evaluate(() => window.rename(['Accueil', 'Recherche', 'Favoris', 'Profil']));
		const after = await seen(page);
		assert.equal(after.current, 1);
		assert.deepEqual(after.names, ['Accueil', 'Recherche', 'Favoris', 'Profil']);
		assert.equal(after.kept, true);
		assert.equal(await made(), first, 'the bar was not made again');
		assert.deepEqual(await page.evaluate(() => window.selected), [2], 'nothing more was chosen');

		await page.evaluate(() => window.restyle('other'));
		assert.equal((await seen(page)).mine, 'liquid-glass-tab-bar other');
		assert.equal(
			await page.evaluate(() => getComputedStyle(document.querySelector('nav')).position),
			'fixed'
		);

		// `bottom` is kept when the component's own `style` is written again.
		const top = () =>
			page.evaluate(() => document.querySelector('nav').getBoundingClientRect().top);
		await page.evaluate(() => window.lift(100));
		assert.equal(await top(), 874 - 100 - 62);
		await page.evaluate(() => window.restyle('mine'));
		assert.equal(await top(), 874 - 100 - 62);
		await page.evaluate(() => window.lift());
		assert.equal(await top(), BAR.top);

		// So is the width of a bar of few tabs, which is only as wide as they need.
		const across = () =>
			page.evaluate(() => {
				const box = document.querySelector('nav').getBoundingClientRect();
				return [box.left, box.width];
			});
		assert.deepEqual(await across(), [BAR.left, BAR.width]);
		await page.evaluate(() => window.rename(['Home', 'Search', 'Saved']));
		assert.deepEqual(await across(), [64, 274]);
		await page.evaluate(() => window.restyle('other'));
		assert.deepEqual(await across(), [64, 274]);

		await page.evaluate(() => window.remove());
		assert.equal(await page.evaluate(() => document.querySelectorAll('nav, canvas').length), 0);
		assert.deepEqual(errors, []);
		await context.close();
	});
}
