// A page that scrolls under the bar: its copy moved, and only what is near gone through.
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

/** But for a file the harness asks for and the tests do not carry. */
const real = (errors) => errors.filter((error) => !error.includes('404'));
const made = (page) => page.evaluate(() => window.bar.copied);
const since = (now, then) => ({
	copies: now.copies - then.copies,
	pruned: now.pruned - then.pruned,
	slides: now.slides - then.slides
});
/** The moved copy against a fresh one: of 255, over the bar. */
const same = ({ mean, worst }, what) => {
	assert.ok(mean < 0.5, `${what}: mean difference ${mean.toFixed(2)}`);
	assert.ok(worst <= 12, `${what}: worst difference ${worst}`);
};

test('a scrolled page is shown by moving its copy, and that is the page as copied afresh', async () => {
	const { page, context, errors } = await open(browser, server.base, { worker: 0, feed: 80 });
	for (const [frames, step] of [
		[40, 7],
		[25, -5],
		[12, 2.5]
	]) {
		const then = await made(page);
		const now = since(await page.evaluate(([f, s]) => window.roll(f, s), [frames, step]), then);
		assert.ok(now.slides >= frames - 4, `${now.slides} of ${frames} frames moved the copy`);
		assert.ok(now.copies <= 4, `${now.copies} copies in ${frames} frames`);
		same(await page.evaluate(() => window.afresh()), `${step} points a frame`);
	}
	assert.deepEqual(real(errors), []);
	await context.close();
});

test('a page left alone after a scroll is copied once more, as it lies', async () => {
	const { page, context } = await open(browser, server.base, { worker: 0, feed: 80 });
	await page.evaluate(() => window.roll(20, 7));
	const then = await made(page);
	await page.waitForTimeout(500);
	const now = since(await made(page), then);
	assert.deepEqual([now.copies, now.slides], [1, 0]);
	same(await page.evaluate(() => window.afresh()), 'at rest');
	await context.close();
});

test('with something held to the screen under the bar the page is copied each time', async () => {
	const { page, context } = await open(browser, server.base, { worker: 0, feed: 80, pin: 1 });
	const now = await page.evaluate(() => window.roll(30, 7));
	assert.equal(now.slides, 0);
	assert.ok(now.copies >= 30, `${now.copies} copies`);
	same(await page.evaluate(() => window.afresh()), 'held');
	await context.close();
});

test('a page that scrolls inside an element which ends under the bar is copied each time', async () => {
	const { page, context } = await open(browser, server.base, { worker: 0, feed: 80, within: 1 });
	const now = await page.evaluate(() => window.roll(30, 7));
	assert.equal(now.slides, 0);
	assert.ok(now.copies >= 30, `${now.copies} copies`);
	same(await page.evaluate(() => window.afresh()), 'within');
	await context.close();
});

test('only the elements near the bar are gone through, and the copy is the same', async () => {
	const { page, context, errors } = await open(browser, server.base, { worker: 0, feed: 600 });
	// The first scroll starts the watch of what is near.
	await page.evaluate(() => window.roll(3, 7));
	await page.waitForTimeout(600);
	for (const step of [150, -150, 190]) {
		const then = await made(page);
		const now = since(await page.evaluate((s) => window.roll(12, s), step), then);
		assert.ok(now.pruned >= 4, `${now.pruned} of ${now.copies} copies from what is near`);
		same(await page.evaluate(() => window.afresh()), `${step} points a frame`);
	}
	// A leap: what is near is not known, and all is gone through.
	const then = await made(page);
	const now = since(await page.evaluate(() => window.roll(1, 9000)), then);
	assert.ok(now.copies > now.pruned, `${now.pruned} of ${now.copies} copies from what is near`);
	same(await page.evaluate(() => window.afresh()), 'a leap');
	// Elements added far off, then scrolled to.
	await page.evaluate(() => {
		const more = document.createElement('section');
		more.style.cssText = 'height: 300px; background: #fc0';
		more.textContent = 'added later';
		document.querySelector('.page').append(more);
	});
	await page.evaluate(() => {
		const all = document.scrollingElement;
		all.scrollTop = all.scrollHeight - innerHeight - 900;
		return window.roll(8, 110);
	});
	same(await page.evaluate(() => window.afresh()), 'added');
	assert.deepEqual(real(errors), []);
	await context.close();
});
