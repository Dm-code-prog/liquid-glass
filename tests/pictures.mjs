// Makes the README's pictures (`docs/*.png`) from the bar itself: `node tests/pictures.mjs`.
// The page under the bar is a gallery of the photographs in `tests/photos/`,
// which are not in the repository; without them it is plain tiles.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { serve, chrome, open, hasSymbols } from './serve.mjs';

const docs = new URL('../docs/', import.meta.url);
const server = await serve();
const browser = await chrome();
const demo = server.page(new URL('./demo.html', import.meta.url));
const photos = (await readdir(new URL('./photos/', import.meta.url)).catch(() => []))
	.filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
	.sort();
/** The page of an app under the bar: the gallery, scrolled so that the bar lies across its photographs. */
const feed = {
	page: 'feed',
	scheme: 'light',
	scroll: 70,
	...(photos.length ? { photos: photos.join('|') } : {})
};

/** The foot of the screen, where the bar is: 402 points wide, from `top` down. */
const foot = (top) => ({ x: 0, y: top, width: 402, height: 874 - top });

/** Where the pictures of the bar under a finger start: enough of the page above the bar to see what it is. */
const STRIP = 694;

/** Pictures one under another, as one. */
async function stack(page, pictures, gap = 0, type = 'image/png') {
	const bytes = await page.evaluate(
		async ([pictures, gap, type]) => {
			const bitmaps = await Promise.all(
				pictures.map((bytes) =>
					createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
				)
			);
			const height = bitmaps.reduce((sum, one) => sum + one.height, gap * (bitmaps.length - 1));
			const canvas = new OffscreenCanvas(bitmaps[0].width, height);
			const ctx = canvas.getContext('2d');
			let y = 0;
			for (const bitmap of bitmaps) {
				ctx.drawImage(bitmap, 0, y);
				y += bitmap.height + gap;
			}
			const blob = await canvas.convertToBlob({ type, quality: 0.9 });
			return [...new Uint8Array(await blob.arrayBuffer())];
		},
		[pictures.map((picture) => [...picture]), gap, type]
	);
	return Buffer.from(bytes);
}

// Under a finger: at rest, the lens lifted on the tab the finger came down
// on, and dragged half way to the next. The engine's clock is stepped by
// hand, so the pictures are the same every time.
{
	const { page, context } = await open(browser, demo, { ...feed, worker: 0 });
	const still = () =>
		page.evaluate(() => {
			for (let n = 0; n < 60; n++) window.glass.engine.advance(0.1);
			window.glass.engine.draw();
		});
	const shots = [];
	await still();
	shots.push(await page.screenshot({ clip: foot(STRIP) }));
	await page.evaluate(() => {
		window.glass.engine.stop();
		window.glass.engine.receive({ type: 'down', at: 137 });
	});
	await still();
	shots.push(await page.screenshot({ clip: foot(STRIP) }));
	await page.evaluate(() => window.glass.engine.receive({ type: 'move', at: 180 }));
	await still();
	shots.push(await page.screenshot({ clip: foot(STRIP) }));
	// Photographs: WebP, a tenth of the PNG's size.
	await writeFile(new URL('finger.webp', docs), await stack(page, shots, 18, 'image/webp'));
	await context.close();
}

// Beside Apple's: its bar photographed in the iOS 26.5 simulator with a
// finger held on the second tab, and this one drawn in Chrome over the same
// picture, the same strip of the screen (from 764 points down). It needs
// Apple's symbols (README.md beside this file); without them it is left as it is.
if (hasSymbols) {
	const held = JSON.parse(
		await readFile(new URL('./reference/held.json', import.meta.url), 'utf8')
	);
	const { bg, tab, scheme, hold } = held.find((one) => one.name === 'held-dark-checker');
	const { page, context } = await open(browser, server.base, {
		bg,
		tab,
		scheme,
		hold,
		worker: 0,
		raise: 32
	});
	await page.evaluate(() => window.bar.engine.draw());
	const ours = await page.screenshot({ clip: foot(764) });
	const theirs = await page.evaluate(async () => {
		const answer = await fetch('./reference/held-dark-checker.png');
		return [...new Uint8Array(await answer.arrayBuffer())];
	});
	await writeFile(new URL('apple.png', docs), await stack(page, [Buffer.from(theirs), ours], 12));
	await context.close();
}

await browser.close();
await server.close();
