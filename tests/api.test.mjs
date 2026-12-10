// What a page is promised: the bar made as the README says (`demo.ts`).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { serve, chrome, open, PHONE } from './serve.mjs';

let server;
let browser;
let demo;
before(async () => {
	server = await serve();
	browser = await chrome();
	demo = server.page(new URL('./demo.html', import.meta.url));
});
after(async () => {
	await browser?.close();
	await server?.close();
});

const BAR = { left: 21, top: 874 - 21 - 62, width: 360, height: 62 };
const tab = (index) => BAR.left + 9 + ((BAR.width - 18) / 4) * (index + 0.5);
const Y = BAR.top + BAR.height / 2;

const tabsOf = (page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('nav > .liquid-glass-tab')].map((link) => ({
			tag: link.localName,
			name: link.textContent,
			href: link.getAttribute('href'),
			current: link.getAttribute('aria-current')
		}))
	);
const chosen = (page) => page.evaluate(() => [window.selected, window.reselected]);

/** The mean difference of two pictures, of 255. */
const apartOf = (page, first, second) =>
	page.evaluate(
		async (pictures) => {
			const [a, b] = await Promise.all(
				pictures.map(async (bytes) => {
					const bitmap = await createImageBitmap(
						new Blob([new Uint8Array(bytes)], { type: 'image/png' })
					);
					const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
					ctx.drawImage(bitmap, 0, 0);
					return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
				})
			);
			let sum = 0;
			for (let p = 0; p < a.length; p++) sum += Math.abs(a[p] - b[p]);
			return sum / a.length;
		},
		[[...first], [...second]]
	);

test('the bar is where Apple’s is, and its tabs are links with the selected one marked', async () => {
	const { page, context, errors } = await open(browser, demo, { tab: 1 });
	assert.deepEqual(
		await page.evaluate(() => {
			const { left, top, width, height } = document.querySelector('nav').getBoundingClientRect();
			return { left, top, width, height };
		}),
		BAR
	);
	assert.deepEqual(await tabsOf(page), [
		{ tag: 'a', name: 'Home', href: '#home', current: null },
		{ tag: 'a', name: 'Search', href: '#search', current: 'page' },
		{ tag: 'a', name: 'Saved', href: '#saved', current: null },
		{ tag: 'a', name: 'Profile', href: '#profile', current: null }
	]);
	assert.equal(await page.evaluate(() => document.querySelector('nav').dataset.liquidGlass), 'on');
	assert.deepEqual(errors, []);
	await context.close();
});

test('a page’s own rules for links and buttons do not reach into the bar, and its rules for the bar win', async () => {
	for (const query of [{}, { plain: 1 }]) {
		const { page, context } = await open(browser, demo, query);
		const styles = await page.evaluate(() => {
			const style = getComputedStyle(document.querySelector('nav > .liquid-glass-tab'));
			return {
				colour: style.color,
				line: style.textDecorationLine,
				ground: style.backgroundColor,
				border: style.borderTopWidth
			};
		});
		// The names are drawn by the glass: the links' own are not seen.
		assert.deepEqual(styles, {
			colour: 'rgba(0, 0, 0, 0)',
			line: 'none',
			ground: 'rgba(0, 0, 0, 0)',
			border: '0px'
		});
		await page.addStyleTag({ content: 'nav { bottom: 100px; max-width: 300px }' });
		const box = await page.evaluate(() => {
			const { left, top, width } = document.querySelector('nav').getBoundingClientRect();
			return { left, top, width };
		});
		assert.deepEqual(box, { left: 51, top: 874 - 100 - 62, width: 300 });
		await context.close();
	}
});

test('the keyboard chooses a tab, and the selected tab chosen again is told apart', async () => {
	const { page, context } = await open(browser, demo);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Search');
	await page.keyboard.press('Enter');
	assert.deepEqual(await chosen(page), [[1], []]);
	assert.equal((await tabsOf(page))[1].current, 'page');
	// The address is not followed: the page shows its own, by `onSelect`.
	assert.equal(new URL(page.url()).hash, '');
	await page.keyboard.press('Enter');
	assert.deepEqual(await chosen(page), [[1], [1]]);
	await context.close();
});

test('a tab without an address is a button, chosen the same ways', async () => {
	const { page, context } = await open(browser, demo, { plain: 1 });
	assert.deepEqual(
		(await tabsOf(page)).map((one) => [one.tag, one.href]),
		Array(4).fill(['button', null])
	);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Space');
	await page.mouse.click(tab(3), Y);
	await page.waitForFunction(() => window.selected.length === 2);
	assert.deepEqual(await chosen(page), [[1, 3], []]);
	await context.close();
});

test('a finger’s tap is told once, and a tap on the selected tab is told as that', async () => {
	const { page, context } = await open(browser, demo);
	await page.mouse.click(tab(2), Y);
	await page.waitForFunction(() => window.selected.length === 1);
	await page.mouse.click(tab(2), Y);
	await page.waitForFunction(() => window.reselected.length === 1);
	await page.waitForTimeout(300);
	assert.deepEqual(await chosen(page), [[2], [2]]);
	assert.equal((await tabsOf(page))[2].current, 'page');
	await context.close();
});

/** Which tab the selected tab's blue is drawn over. */
async function blueOf(page) {
	const shot = await page.screenshot({ clip: { x: BAR.left, y: BAR.top, ...BAR } });
	return page.evaluate(
		async (bytes) => {
			const bitmap = await createImageBitmap(
				new Blob([new Uint8Array(bytes)], { type: 'image/png' })
			);
			const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
			ctx.drawImage(bitmap, 0, 0);
			const { data, width } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
			const counts = [0, 0, 0, 0];
			for (let p = 0; p < data.length; p += 4) {
				if (data[p + 2] - data[p] > 110) counts[Math.floor((((p / 4) % width) / width) * 4)]++;
			}
			return counts.indexOf(Math.max(...counts));
		},
		[...shot]
	);
}

test('a tab tapped while `position` still says where the pages were is not taken back', async () => {
	const { page, context } = await open(browser, demo);
	await page.evaluate(() => window.bar.update({ position: 0 }));
	await page.mouse.click(tab(2), Y);
	await page.waitForFunction(() => window.selected.length === 1);
	// As an app does that sets `selected` on a choice, and whose pages have not moved yet.
	await page.evaluate(() => window.bar.update({ selected: 2, position: 0 }));
	await page.waitForTimeout(900);
	assert.equal(await blueOf(page), 2);
	await page.evaluate(() => window.bar.update({ position: 2 }));
	await page.waitForTimeout(300);
	assert.equal(await blueOf(page), 2);
	// The pages slid by a finger are still followed.
	await page.evaluate(() => window.bar.update({ position: 1, selected: 1 }));
	await page.waitForTimeout(300);
	assert.equal(await blueOf(page), 1);
	await context.close();
});

test('a click that asks for a new window is left to the browser', async () => {
	const { page, context } = await open(browser, demo);
	const prevented = await page.evaluate(() => {
		const click = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
		// The browser's own answer is stood in for: nothing is opened here.
		addEventListener('click', (event) => event.preventDefault(), { once: true });
		const link = document.querySelector('nav > .liquid-glass-tab:nth-of-type(3)');
		let before = null;
		link.addEventListener('click', (event) => (before = event.defaultPrevented), { once: true });
		link.dispatchEvent(click);
		return before;
	});
	assert.equal(prevented, false);
	assert.deepEqual(await chosen(page), [[], []]);
	await context.close();
});

test('a real click with the key for a new window held chooses nothing here', async () => {
	const { page, context } = await open(browser, demo);
	await page.keyboard.down('Meta');
	await page.mouse.click(tab(2), Y);
	await page.keyboard.up('Meta');
	await page.waitForTimeout(300);
	assert.deepEqual(await chosen(page), [[], []]);
	assert.equal((await tabsOf(page))[0].current, 'page');
	await context.close();
});

test('without `onSelect` the bar follows its tabs’ links, for a finger and for the keyboard', async () => {
	const { page, context, errors } = await open(browser, demo, { follow: 1 });
	await page.mouse.click(tab(2), Y);
	await page.waitForFunction(() => location.hash === '#saved');
	assert.equal((await tabsOf(page))[2].current, 'page');
	await page.focus('nav > a.liquid-glass-tab:nth-of-type(2)');
	await page.keyboard.press('Enter');
	await page.waitForFunction(() => location.hash === '#search');
	assert.equal((await tabsOf(page))[1].current, 'page');
	assert.deepEqual(errors, []);
	await context.close();
});

test('a picture from another site under the bar is left out of the glass, which goes on', async () => {
	// Another port is another site, and this one gives no leave to read its pictures.
	const picture = await readFile(new URL('./backgrounds/blue.png', import.meta.url));
	const other = createServer((request, response) => {
		response.setHeader('Content-Type', 'image/png');
		response.end(picture);
	});
	await new Promise((listening) => other.listen(0, '127.0.0.1', listening));
	const foreign = `http://127.0.0.1:${other.address().port}/blue.png`;
	const { page, context, errors } = await open(browser, demo, { page: 'feed', foreign });
	assert.equal(
		await page.evaluate(() => document.querySelector('body > img').naturalWidth > 0),
		true,
		'the picture is on the page'
	);
	await page.evaluate(() => window.glass.counts());
	await page.evaluate(() => scrollBy(0, 40));
	await page.waitForTimeout(300);
	assert.ok((await page.evaluate(() => window.glass.counts())).frames > 0);
	assert.equal(await page.evaluate(() => document.querySelector('nav').dataset.liquidGlass), 'on');
	assert.deepEqual(errors, []);
	await context.close();
	await new Promise((closed) => other.close(closed));
});

test('a page whose `html` is only as tall as the screen is copied all the same when it scrolls', async () => {
	const shot = async (query) => {
		const { page, context } = await open(browser, demo, { page: 'feed', scroll: 110, ...query });
		const bytes = await page.screenshot({
			clip: { x: 0, y: BAR.top - 20, width: 402, height: 90 }
		});
		return { page, context, bytes };
	};
	const tall = await shot({ tall: 1 });
	const grown = await shot({});
	const apart = await apartOf(grown.page, tall.bytes, grown.bytes);
	assert.ok(apart < 1, `${apart}`);
	await tall.context.close();
	await grown.context.close();
});

test('options changed after the bar is made: the same bar shows them', async () => {
	const { page, context, errors } = await open(browser, demo);
	const canvas = await page.evaluateHandle(() => document.querySelector('nav canvas'));
	await page.evaluate(() => document.querySelector('nav > .liquid-glass-tab').focus());

	await page.evaluate(() =>
		window.bar.update({
			selected: 3,
			tint: 'var(--accent)',
			tabs: window.tabs.map((one, index) => ({
				...one,
				label: ['Un', 'Deux', 'Trois', 'Quatre'][index]
			}))
		})
	);
	const tabs = await tabsOf(page);
	assert.deepEqual(
		tabs.map((one) => one.name),
		['Un', 'Deux', 'Trois', 'Quatre']
	);
	assert.equal(tabs[3].current, 'page');
	assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Un');
	assert.equal(
		await page.evaluate((first) => first === document.querySelector('nav canvas'), canvas),
		true
	);
	assert.deepEqual(await chosen(page), [[], []]);

	// The tint is the page's `--accent` now: red, where it was blue.
	await page.waitForTimeout(900);
	const shot = await page.screenshot({ clip: { x: BAR.left, y: BAR.top, ...BAR } });
	const reds = await page.evaluate(
		async (bytes) => {
			const bitmap = await createImageBitmap(
				new Blob([new Uint8Array(bytes)], { type: 'image/png' })
			);
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			const ctx = canvas.getContext('2d');
			ctx.drawImage(bitmap, 0, 0);
			const { data, width } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
			const counts = [0, 0];
			for (let p = 0; p < data.length; p += 4) {
				if (data[p] - data[p + 2] > 110) counts[(p / 4) % width > (width * 3) / 4 ? 1 : 0]++;
			}
			return counts;
		},
		[...shot]
	);
	assert.equal(reds[0], 0, 'no other tab is tinted');
	assert.ok(reds[1] > 500, `the fourth tab is in the tint (${reds[1]} pixels)`);

	await page.evaluate(() =>
		window.bar.update({ tabs: [{ label: 'One', icon: './icons/home.svg' }, window.tabs[1]] })
	);
	assert.deepEqual(await tabsOf(page), [
		{ tag: 'button', name: 'One', href: null, current: null },
		{ tag: 'a', name: 'Search', href: '#search', current: 'page' }
	]);
	assert.deepEqual(errors, []);
	await context.close();
});

test('a bar of up to three tabs is only as wide as they need, in the screen’s middle', async () => {
	const { page, context, errors } = await open(browser, demo);
	const across = (count) =>
		page.evaluate((count) => {
			window.bar.update({ tabs: window.tabs.slice(0, count), selected: 0 });
			const box = document.querySelector('nav').getBoundingClientRect();
			return [box.left, box.width];
		}, count);
	assert.deepEqual(await across(3), [64, 274]);
	assert.deepEqual(await across(2), [107, 188]);
	assert.deepEqual(await across(1), [150, 102]);
	assert.deepEqual(await across(4), [BAR.left, BAR.width]);
	// A tap lands on the tab drawn there.
	await across(3);
	await page.waitForTimeout(300);
	await page.mouse.click(64 + 4 + 94 + 86 + 47, Y);
	await page.waitForFunction(() => window.selected.length === 1);
	assert.deepEqual(await chosen(page), [[2], []]);
	assert.deepEqual(errors, []);
	await context.close();
});

test('`bottom` is how far the bar is from the screen’s foot, given at first or later', async () => {
	const top = (page) =>
		page.evaluate(() => document.querySelector('nav').getBoundingClientRect().top);
	const shot = (page) =>
		page.screenshot({ clip: { x: 0, y: 874 - 100 - 62 - 20, width: 402, height: 110 } });
	// Scrolled to where the page is as light under the bar in both places: the glass keeps its tone.
	const first = await open(browser, demo, { page: 'feed', scroll: 20, bottom: 100 });
	assert.equal(await top(first.page), 874 - 100 - 62);

	const later = await open(browser, demo, { page: 'feed', scroll: 20 });
	assert.equal(await top(later.page), BAR.top);
	await later.page.evaluate(() => window.bar.update({ bottom: '100px' }));
	assert.equal(await top(later.page), 874 - 100 - 62);
	// The glass shows what is under the bar where it is now.
	await later.page.waitForTimeout(300);
	const apart = await apartOf(later.page, await shot(first.page), await shot(later.page));
	assert.ok(apart < 1, `${apart}`);

	// Not a length, or taken back: Apple's place again.
	await later.page.evaluate(() => window.bar.update({ bottom: 'low' }));
	assert.equal(await top(later.page), BAR.top);
	await later.page.evaluate(() => window.bar.update({ bottom: 40 }));
	await later.page.evaluate(() => window.bar.update({ bottom: undefined }));
	assert.equal(await top(later.page), BAR.top);
	await later.page.evaluate(() => window.bar.destroy());
	assert.equal(
		await later.page.evaluate(() => document.querySelector('nav').outerHTML),
		'<nav class=""></nav>'
	);
	assert.deepEqual([...first.errors, ...later.errors], []);
	await first.context.close();
	await later.context.close();
});

test('taken away, the bar leaves the element as it was', async () => {
	const { page, context } = await open(browser, demo);
	await page.evaluate(() => window.bar.destroy());
	assert.equal(
		await page.evaluate(() => document.querySelector('nav').outerHTML),
		'<nav class=""></nav>'
	);
	await page.mouse.click(tab(2), Y);
	await page.waitForTimeout(200);
	assert.deepEqual(await chosen(page), [[], []]);
	await context.close();
});

test('without WebGL the bar is plain: its names show, and a click on a tab chooses it', async () => {
	const context = await browser.newContext(PHONE);
	await context.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
			return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
		};
		// A worker has its own canvases: the page is made to draw, and cannot.
		delete window.Worker;
	});
	const page = await context.newPage();
	await page.goto(demo);
	await page.waitForSelector('html[data-ready]', { state: 'attached' });
	assert.equal(await page.evaluate(() => document.querySelector('nav').dataset.liquidGlass), 'off');
	assert.equal(await page.evaluate(() => document.querySelector('nav canvas')), null);
	const colour = await page.evaluate(
		() => getComputedStyle(document.querySelector('nav > .liquid-glass-tab')).color
	);
	assert.notEqual(colour, 'rgba(0, 0, 0, 0)');
	await page.mouse.click(tab(2), Y);
	assert.deepEqual(await chosen(page), [[2], []]);
	assert.equal((await tabsOf(page))[2].current, 'page');
	await page.mouse.click(tab(2), Y);
	assert.deepEqual(await chosen(page), [[2], [2]]);
	await context.close();
});
