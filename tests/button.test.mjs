// The glass button: Apple's sizes, the tab bar's glass, and a button's own manners.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, chrome, open, PHONE } from './serve.mjs';

let server;
let browser;
let buttons;
before(async () => {
	server = await serve();
	browser = await chrome();
	buttons = server.page(new URL('./buttons.html', import.meta.url));
});
after(async () => {
	await browser?.close();
	await server?.close();
});

/** Apple's four, in points: regular and large, each with a symbol and without. */
const APPLE = [
	[120 + 1 / 3, 34 + 1 / 3],
	[92 + 2 / 3, 34 + 1 / 3],
	[136 + 1 / 3, 50 + 1 / 3],
	[108 + 2 / 3, 50 + 1 / 3]
];
const TOPS = [214, 288 + 1 / 3, 362 + 2 / 3, 453];
const middle = (index) => [60 + APPLE[index][0] / 2, TOPS[index] + APPLE[index][1] / 2];

const boxes = (page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('main button')].map((button) => {
			const { width, height } = button.getBoundingClientRect();
			return [width, height];
		})
	);
/** The colour of one pixel of the screen, a point given. */
const pixel = async (page, x, y) =>
	page.evaluate(
		async ([bytes, x, y]) => {
			const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
			const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
			ctx.drawImage(bitmap, 0, 0);
			return [...ctx.getImageData(Math.round(x * 3), Math.round(y * 3), 1, 1).data.slice(0, 3)];
		},
		[[...(await page.screenshot())], x, y]
	);
const near = (found, wanted, by, what) =>
	assert.ok(Math.abs(found - wanted) <= by, `${what}: ${found}, not ${wanted}`);

test('the buttons are the size of Apple’s, each a real button named by its label', async () => {
	const { page, context, errors } = await open(browser, buttons);
	(await boxes(page)).forEach(([width, height], index) => {
		// A name is as wide as the browser's own face sets it: Chrome's is a third of a point off.
		near(width, APPLE[index][0], 0.4, `button ${index}'s width`);
		near(height, APPLE[index][1], 0.01, `button ${index}'s height`);
	});
	assert.deepEqual(
		await page.evaluate(() =>
			[...document.querySelectorAll('main button')].map((button) => [
				button.type,
				button.textContent,
				button.dataset.liquidGlass
			])
		),
		APPLE.map(() => ['button', 'Continue', 'on'])
	);
	assert.deepEqual(errors, []);
	await context.close();
});

for (const [scheme, grounds] of [
	['dark', { black: 19, g128: 88 }],
	['light', { white: 253 }]
]) {
	test(`the glass is the tab bar’s, as Apple’s button’s is: ${scheme}`, async () => {
		for (const [bg, tone] of Object.entries(grounds)) {
			const query = bg === 'white' ? { scheme } : { scheme, bg };
			const { page, context } = await open(browser, buttons, query);
			// Left of the name, in the large button without a symbol.
			const [x, y] = [60 + 10, middle(3)[1]];
			for (const channel of await pixel(page, x, y)) near(channel, tone, 2, `glass over ${bg}`);
			await context.close();
		}
	});
}

test('the name is solid ink, where Apple’s is', async () => {
	const { page, context } = await open(browser, buttons);
	// The symbol's middle: a disc 17 points wide, 13 1/3 into the regular button.
	assert.deepEqual(await pixel(page, 60 + 13 + 1 / 3 + 8.5, middle(0)[1]), [255, 255, 255]);
	await context.close();
});

for (const worker of [1, 0]) {
	test(`a finger’s tap is one click; let go beside the button, none (${worker ? 'worker' : 'page'})`, async () => {
		const { page, context, errors } = await open(browser, buttons, { worker }, { hasTouch: true });
		await page.touchscreen.tap(...middle(2));
		await page.waitForTimeout(100);
		assert.deepEqual(await page.evaluate(() => window.pressed), [2]);
		await page.mouse.move(...middle(1));
		await page.mouse.down();
		await page.mouse.move(middle(1)[0], middle(1)[1] + 60);
		await page.mouse.up();
		await page.mouse.click(...middle(0));
		await page.waitForTimeout(100);
		assert.deepEqual(await page.evaluate(() => window.pressed), [2, 0]);
		assert.deepEqual(errors, []);
		await context.close();
	});
}

test('held, the button swells as Apple’s does, and lets go', async () => {
	const { page, context } = await open(browser, buttons, { worker: 0, bg: 'g128' });
	// The page is 128 grey: the glass on it is darker at rest, and lighter under a finger.
	const edge = async () =>
		page.evaluate(
			async ([bytes, y]) => {
				const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
				const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
				ctx.drawImage(bitmap, 0, 0);
				const row = ctx.getImageData(0, Math.round(y * 3), 75 * 3, 1).data;
				for (let x = 40 * 3; x < 75 * 3; x++) if (Math.abs(row[4 * x] - 128) > 12) return x / 3;
			},
			[[...(await page.screenshot())], middle(2)[1]]
		);
	near(await edge(), 60.5, 1, 'the left end at rest');
	await page.mouse.move(...middle(2));
	await page.mouse.down();
	await page.waitForTimeout(900);
	// Apple's large button, 136 1/3 wide, is 152 under a finger.
	near(await edge(), 52.5, 1.2, 'the left end under a finger');
	await page.mouse.up();
	await page.waitForTimeout(900);
	near(await edge(), 60.5, 1, 'the left end let go');
	assert.deepEqual(await page.evaluate(() => window.pressed), [2]);
	await context.close();
});

test('the keyboard presses it, and a disabled button is not pressed', async () => {
	const { page, context, errors } = await open(browser, buttons, { worker: 0 });
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Space');
	assert.deepEqual(await page.evaluate(() => window.pressed), [0, 1]);
	await page.evaluate(() => (document.querySelectorAll('main button')[2].disabled = true));
	await page.mouse.click(...middle(2));
	await page.waitForTimeout(150);
	assert.deepEqual(await page.evaluate(() => window.pressed), [0, 1]);
	assert.deepEqual(errors, []);
	await context.close();
});

test('options changed after it is made: the same button shows them, and taken away it leaves the element as it was', async () => {
	const { page, context, errors } = await open(browser, buttons, { worker: 0 });
	const before = (await boxes(page))[1];
	await page.evaluate(() => window.buttons[1].update({ label: 'Go', size: 'large' }));
	await page.waitForTimeout(200);
	const after = (await boxes(page))[1];
	assert.ok(after[0] < before[0] - 20, `a shorter name, a narrower button: ${after[0]}`);
	near(after[1], 50 + 1 / 3, 0.01, 'the large height');
	assert.equal(
		await page.evaluate(() => document.querySelectorAll('main button')[1].textContent),
		'Go'
	);
	assert.deepEqual(
		await page.evaluate(() => {
			const host = document.querySelectorAll('main button')[1];
			window.buttons[1].destroy();
			return [
				host.className,
				host.childNodes.length,
				host.dataset.liquidGlass ?? null,
				host.hasAttribute('type')
			];
		}),
		['', 0, null, false]
	);
	assert.deepEqual(errors, []);
	await context.close();
});

test('without WebGL the button is plain: its name shows, and a click presses it', async () => {
	const context = await browser.newContext(PHONE);
	await context.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
			return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
		};
		delete window.Worker;
	});
	const page = await context.newPage();
	await page.goto(buttons);
	await page.waitForSelector('html[data-ready]', { state: 'attached' });
	assert.deepEqual(
		await page.evaluate(() => {
			const host = document.querySelector('main button');
			return [host.dataset.liquidGlass, getComputedStyle(host).color !== 'rgba(0, 0, 0, 0)'];
		}),
		['off', true]
	);
	await page.mouse.click(...middle(0));
	assert.deepEqual(await page.evaluate(() => window.pressed), [0]);
	await context.close();
});

// Strict mode makes React's button twice: the first is taken away whole.
for (const [name, file, first] of [
	['Svelte', './button-svelte.html', 1],
	['React', './button-react.html', 2]
]) {
	test(`${name}: one button, made once, kept while its properties change, and gone with the component`, async () => {
		const { page, context, errors } = await open(
			browser,
			server.page(new URL(file, import.meta.url))
		);
		const seen = () =>
			page.evaluate(() => {
				const host = document.querySelector('#app button');
				return {
					buttons: document.querySelectorAll('button.liquid-glass-button').length,
					canvases: document.querySelectorAll('button canvas').length,
					made: window.made.length,
					mine: host?.className,
					described: host?.getAttribute('aria-describedby'),
					name: host?.textContent,
					width: host?.getBoundingClientRect().width
				};
			});
		const at = await seen();
		assert.deepEqual(
			{ ...at, width: 0 },
			{
				buttons: 1,
				canvases: 1,
				made: first,
				mine: 'liquid-glass-button mine',
				described: 'app',
				name: 'Continue',
				width: 0
			}
		);
		near(at.width, 120 + 1 / 3, 0.4, 'the width');
		await page.mouse.click(60 + 60, 200 + 17);
		await page.evaluate(() => window.rename('Go'));
		await page.evaluate(() => window.restyle('yours'));
		await page.waitForTimeout(150);
		await page.mouse.click(60 + 20, 200 + 17);
		const later = await seen();
		assert.equal(later.made, first);
		assert.equal(later.mine, 'liquid-glass-button yours');
		assert.equal(later.name, 'Go');
		assert.ok(later.width < at.width - 20, `narrower: ${later.width}`);
		assert.deepEqual(await page.evaluate(() => window.pressed), ['Continue', 'Go']);
		await page.evaluate(() => window.remove());
		assert.equal(await page.evaluate(() => document.querySelectorAll('button, canvas').length), 0);
		assert.deepEqual(errors, []);
		await context.close();
	});
}
