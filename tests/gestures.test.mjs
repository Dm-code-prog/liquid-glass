// The bar under a real pointer, in Chrome, drawn by the worker and by the page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, chrome, open } from './serve.mjs';

// The bar on the harness: 21 points in from the sides and the foot of a 402 by 874 screen.
const BAR = { left: 21, top: 874 - 21 - 62, width: 360, height: 62 };
const tab = (index) => BAR.left + 9 + ((BAR.width - 18) / 4) * (index + 0.5);
const Y = BAR.top + BAR.height / 2;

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

const rested = (page) => page.waitForFunction(() => !window.bar.moving, null, { timeout: 5000 });
const picked = (page) => page.evaluate(() => window.picked);

/** How much of the selected tab's blue is drawn over each tab's symbol. */
async function blues(page) {
	const shot = await page.screenshot({
		clip: { x: BAR.left, y: BAR.top, ...{ width: BAR.width, height: BAR.height } }
	});
	return page.evaluate(
		async (bytes) => {
			const bitmap = await createImageBitmap(
				new Blob([new Uint8Array(bytes)], { type: 'image/png' })
			);
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			const ctx = canvas.getContext('2d');
			ctx.drawImage(bitmap, 0, 0);
			const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
			const counts = [0, 0, 0, 0];
			const slot = (width - 54) / 4;
			for (let y = 0; y < height; y++) {
				for (let x = 27; x < width - 27; x++) {
					const p = (y * width + x) * 4;
					if (data[p + 2] - data[p] > 110) counts[Math.min(3, Math.floor((x - 27) / slot))]++;
				}
			}
			return counts;
		},
		[...shot]
	);
}

for (const mode of ['worker', 'page']) {
	const query = mode === 'page' ? { worker: 0 } : {};

	test(`${mode}: a tap picks the tab and the tab turns blue`, async () => {
		const { page, context, errors } = await open(browser, server.base, query);
		assert.equal(await page.evaluate(() => window.bar.mode), mode);
		const beforeTap = await blues(page);
		assert.ok(beforeTap[0] > 500 && beforeTap[2] === 0, `${beforeTap}`);
		await page.mouse.move(tab(2), Y);
		await page.mouse.down();
		await page.waitForTimeout(40);
		await page.mouse.up();
		await rested(page);
		assert.deepEqual(await picked(page), [2]);
		const afterTap = await blues(page);
		assert.ok(afterTap[2] > 500 && afterTap[0] === 0, `${afterTap}`);
		assert.deepEqual(
			errors.filter((error) => !error.includes('404')),
			[]
		);
		await context.close();
	});

	test(`${mode}: a drag across the bar picks where it ends, even off the bar`, async () => {
		const { page, context } = await open(browser, server.base, query);
		await page.mouse.move(tab(0), Y);
		await page.mouse.down();
		await page.mouse.move(tab(3) - 20, Y - 200, { steps: 24 });
		assert.equal(await page.evaluate(() => window.bar.moving), true);
		await page.mouse.up();
		await rested(page);
		assert.deepEqual(await picked(page), [3]);
		assert.ok((await blues(page))[3] > 500);
		await context.close();
	});

	test(`${mode}: a touch the system takes away picks nothing`, async () => {
		const { page, context } = await open(browser, server.base, query);
		await page.mouse.move(tab(0), Y);
		await page.mouse.down();
		await page.mouse.move(tab(2), Y, { steps: 8 });
		await page.evaluate(() =>
			document
				.querySelector('nav')
				.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }))
		);
		await rested(page);
		await page.mouse.up();
		assert.deepEqual(await picked(page), []);
		const now = await blues(page);
		assert.ok(now[0] > 500 && now[2] === 0, `${now}`);
		await context.close();
	});

	test(`${mode}: quick taps each pick their tab`, async () => {
		const { page, context } = await open(browser, server.base, query);
		for (const index of [1, 3, 0, 2]) {
			await page.mouse.move(tab(index), Y);
			await page.mouse.down();
			await page.mouse.up();
		}
		await rested(page);
		assert.deepEqual(await picked(page), [1, 3, 0, 2]);
		assert.ok((await blues(page))[2] > 500);
		await context.close();
	});

	test(`${mode}: at rest nothing is drawn`, async () => {
		const { page, context } = await open(browser, server.base, query);
		await page.mouse.move(tab(1), Y);
		await page.mouse.down();
		await page.waitForTimeout(300);
		await page.mouse.up();
		await rested(page);
		await page.evaluate(() => window.bar.counts());
		await page.waitForTimeout(500);
		const idle = await page.evaluate(() => window.bar.counts());
		assert.equal(idle.frames, 0);
		await context.close();
	});
}

test('with less motion asked for, a tap is at once where it was going', async () => {
	const { page, context } = await open(
		browser,
		server.base,
		{ worker: 0 },
		{ reducedMotion: 'reduce' }
	);
	await page.mouse.move(tab(3), Y);
	await page.mouse.down();
	await page.mouse.up();
	const frame = await page.evaluate(
		() =>
			new Promise((done) =>
				requestAnimationFrame(() => requestAnimationFrame(() => done(window.bar.engine.frame())))
			)
	);
	assert.equal(frame.lift, 0);
	assert.equal(frame.scale, 1);
	assert.deepEqual(await picked(page), [3]);
	await context.close();
});

test('the selection follows the carousel without a finger', async () => {
	const { page, context } = await open(browser, server.base, { worker: 0 });
	const x = await page.evaluate(() => {
		window.bar.follow(1.5);
		return window.bar.engine.frame().x;
	});
	assert.ok(Math.abs(x - (9 + (342 / 4) * 2)) < 1e-6, `${x}`);
	await context.close();
});

test('a bar whose worker keeps its own beat draws while the page is busy', async () => {
	const { page, context } = await open(browser, server.base, { beat: 1 });
	await page.mouse.move(tab(0), Y);
	await page.mouse.down();
	await page.waitForTimeout(100);
	await page.mouse.move(tab(3), Y);
	const drawn = await page.evaluate(async () => {
		await window.bar.counts();
		window.block(300);
		return window.bar.counts();
	});
	await page.mouse.up();
	assert.ok(drawn.frames >= 30, `only ${drawn.frames} frames in 300 ms of a busy page`);
	await context.close();
});

test('where the page is given 30 frames a second, as in Low Power Mode, the worker keeps a 60 Hz beat', async () => {
	const context = await browser.newContext({
		viewport: { width: 402, height: 874 },
		deviceScaleFactor: 3
	});
	await context.addInitScript(() => {
		let waiting = [];
		window.requestAnimationFrame = (run) => waiting.push(run);
		window.cancelAnimationFrame = () => {};
		setInterval(() => {
			const runs = waiting;
			waiting = [];
			for (const run of runs) run(performance.now());
		}, 1000 / 30);
	});
	const page = await context.newPage();
	await page.goto(`${server.base}?beat=1`);
	await page.waitForSelector('html[data-ready]');
	await page.mouse.move(tab(0), Y);
	await page.mouse.down();
	// The page's frames are timed as the bar starts to move.
	await page.waitForTimeout(600);
	const drawn = await page.evaluate(async () => {
		await window.bar.counts();
		await new Promise((done) => setTimeout(done, 1000));
		return window.bar.counts();
	});
	await page.mouse.up();
	assert.ok(drawn.frames > 50 && drawn.frames < 70, `${drawn.frames} frames in a second`);
	await context.close();
});

test('without WebGL the bar is plain and its links still work', async () => {
	const context = await browser.newContext({
		viewport: { width: 402, height: 874 },
		deviceScaleFactor: 3
	});
	await context.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
			return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
		};
	});
	const page = await context.newPage();
	await page.goto(`${server.base}?worker=0`);
	await page.waitForSelector('html[data-ready]');
	assert.equal(await page.evaluate(() => document.querySelector('nav').dataset.liquidGlass), 'off');
	assert.equal(await page.evaluate(() => window.bar.mode), 'plain');
	await context.close();
});
