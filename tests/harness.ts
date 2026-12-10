/**
 * The tab bar alone on a page, for the pixel tests and the benchmarks.
 * The address says what to show:
 *   ?bg=<name>      a picture from `backgrounds/` behind the bar
 *   ?ground=<css>   or a flat colour
 *   ?tab=<0..3>     the selected tab
 *   ?scheme=dark|light
 *   ?names=a|b|c|d  the tabs' names, when not the English ones
 *   ?mark=<name>    a picture from `marks/` in place of every symbol
 *   ?tint=<rrggbb>  the tint
 *   ?worker=0       draw on the page, where the tests can step the clock
 *   ?hold=<points>  a finger held that far along the bar (with worker=0)
 *   ?drag=<points>  and then dragged to there
 *   ?beat=1         the worker keeps its own 120 Hz beat, as on an iPhone
 *   ?show=1         writes on the page how the bar is drawn and how fast, for a phone
 *   ?feed=<n>       the page is that many blocks of colour and words, and scrolls
 *   ?within=1       inside an element, not as the document
 *   ?pin=1          with a patch of colour held to the screen under the bar
 *   ?stall=<ms>     the page's thread is kept that long by each tab that is chosen
 */
import { paintBackdrop } from '../src/core/backdrop.ts';
import { createTabBar } from '../src/index.ts';
import * as metrics from '../src/tab-bar/metrics.ts';
import { glassOf } from '../src/tab-bar/tab-bar.ts';
import { drawn } from './ready.ts';

const query = new URLSearchParams(location.search);
const page = document.querySelector<HTMLElement>('.page')!;
const nav = document.querySelector('nav')!;
const ground = query.get('ground') ?? '#000';
page.style.background = ground;
document.body.style.background = ground;

const bg = query.get('bg');
if (bg) {
	const image = new Image();
	image.src = bg.startsWith('/') || bg.startsWith('http') ? bg : `./backgrounds/${bg}.png`;
	await image.decode();
	// The reference app showed its pictures 32 pixels (of 3 to a point) higher.
	image.style.top = `${-Number(query.get('raise') ?? 0) / 3}px`;
	page.append(image);
}

// What the bar's own look at the page takes of each frame, for `rollTime`.
const looks: number[] = [];
const feed = Number(query.get('feed') ?? 0);
if (feed) {
	const ask = window.requestAnimationFrame.bind(window);
	window.requestAnimationFrame = (run) =>
		ask((time) => {
			const before = performance.now();
			run(time);
			if (run.name === 'paint') looks.push(performance.now() - before);
		});
	if (query.has('within')) page.style.overflow = 'auto';
	else {
		for (const el of [document.documentElement, document.body]) {
			Object.assign(el.style, { height: 'auto', overflow: 'visible' });
		}
		Object.assign(page.style, { position: 'static', overflow: 'visible' });
	}
	let blocks = '';
	for (let n = 0; n < feed; n++) {
		const colour = `hsl(${(n * 47) % 360} 60% ${30 + (n % 4) * 12}%)`;
		blocks += `<section style="height: ${40 + (n % 5) * 17}px; background: ${colour}"><b style="font: 600 15px system-ui; color: #fff">Block ${n} of the feed</b> <span style="color: #000">words under the bar</span></section>`;
	}
	if (query.has('pin')) {
		blocks += `<i style="position: fixed; left: 40px; bottom: 30px; width: 90px; height: 30px; background: #f0f"></i>`;
	}
	page.insertAdjacentHTML('beforeend', blocks);
}

// Numbers to try in place of the measured ones, as JSON: {"OPTICS": {"bar": [10, 8]}}.
const tune = (changes: Record<string, Record<string, unknown>>) => {
	for (const [name, values] of Object.entries(changes)) {
		Object.assign((metrics as unknown as Record<string, object>)[name], values);
	}
};
if (query.get('tune')) tune(JSON.parse(query.get('tune')!) as Parameters<typeof tune>[0]);

const NAMES = query.get('names')?.split('|') ?? ['Passport', 'Daily tasks', 'Goals', 'Settings'];
// Each symbol, and how wide UIKit takes it to be when it centres it.
const SYMBOLS: [string, number][] = [
	['globe.europe.africa.fill', 82 / 3],
	['calendar.badge.checkmark', 29],
	['target', 82 / 3],
	['gear', 29]
];
const picked: number[] = [];
const again: number[] = [];

const tabBar = createTabBar(nav, {
	tabs: NAMES.map((label, index) => ({
		label,
		icon: query.get('mark')
			? `./marks/${query.get('mark')}.png`
			: { src: `/symbols/${SYMBOLS[index][0]}@3x.png`, align: SYMBOLS[index][1] }
	})),
	selected: Number(query.get('tab') ?? 0),
	scheme: query.get('scheme') === 'light' ? 'light' : 'dark',
	tint: `#${query.get('tint') ?? '0598fa'}`,
	backdrop: page,
	onSelect: (index) => {
		picked.push(index);
		// As an app whose chosen page takes the page's thread a while to show.
		if (query.get('stall')) block(Number(query.get('stall')));
	},
	onReselect: (index) => again.push(index),
	worker: query.get('worker') !== '0'
});
const bar = glassOf(tabBar)!;
if (query.has('beat')) bar.setBeat(query.get('beat') === '1');

const references = new Map<string, Promise<Uint8ClampedArray>>();
function reference(url: string) {
	let wait = references.get(url);
	if (!wait) {
		wait = (async () => {
			const image = new Image();
			image.src = url;
			await image.decode();
			const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(image, 0, 0);
			return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
		})();
		references.set(url, wait);
	}
	return wait;
}
const scratch = new OffscreenCanvas(1, 1);
/**
 * The bar as drawn against a picture of Apple's (a strip of a screenshot from 764
 * points down). Only with `?worker=0`, where the page holds the canvas.
 */
async function compare(
	url: string,
	changes?: Record<string, Record<string, unknown>>,
	names = false,
	/** Only this part of the strip, in its pixels: left, top, right, bottom. */
	box?: [number, number, number, number]
) {
	if (changes) {
		tune(changes);
		bar.repaint();
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
	}
	const theirs = await reference(url);
	const engine = bar.engine!;
	engine.advance(5);
	engine.draw();
	const glass = nav.querySelector('canvas')!;
	scratch.width = glass.width;
	scratch.height = glass.height;
	const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
	ctx.drawImage(glass, 0, 0);
	const ours = ctx.getImageData(0, 0, glass.width, glass.height).data;
	// The canvas starts left of the screen (11 points, for a bar that fills it) and 3 below the strip's top.
	const dx = -Math.round(glass.getBoundingClientRect().left * 3);
	const dy = -9;
	let sum = 0;
	let count = 0;
	let worst = 0;
	for (let y = 0; y < glass.height; y++) {
		const row = y - dy;
		if (row < 0 || row >= 330) continue;
		if (box && (row < box[1] || row >= box[3])) continue;
		// The names sit 41 to 52 points below the bar's top.
		const inBar = (y - 72) / 3;
		if (!names && inBar > 40 && inBar < 53) continue;
		for (let x = Math.max(dx, 0); x < Math.min(glass.width, 1206 + dx); x++) {
			const p = (y * glass.width + x) * 4;
			if (ours[p + 3] < 255) continue;
			if (box && (x - dx < box[0] || x - dx >= box[2])) continue;
			const q = (row * 1206 + (x - dx)) * 4;
			const d = Math.max(
				Math.abs(ours[p] - theirs[q]),
				Math.abs(ours[p + 1] - theirs[q + 1]),
				Math.abs(ours[p + 2] - theirs[q + 2])
			);
			sum += d;
			count++;
			if (d > worst) worst = d;
		}
	}
	return { mean: sum / count, worst, count };
}

/**
 * As `compare`, for the pixels the bar or the lens covers only in part, which it
 * leaves out: over a quarter covered is the edge, less is the shadow alone.
 */
async function edge(url: string) {
	const theirs = await reference(url);
	const engine = bar.engine!;
	engine.advance(5);
	engine.draw();
	const glass = nav.querySelector('canvas')!;
	scratch.width = glass.width;
	scratch.height = glass.height;
	const alone = scratch.getContext('2d', { willReadFrequently: true })!;
	alone.drawImage(glass, 0, 0);
	const alpha = alone.getImageData(0, 0, glass.width, glass.height).data;
	const strip = new OffscreenCanvas(1206, 330);
	const ctx = strip.getContext('2d', { willReadFrequently: true })!;
	ctx.fillStyle = ground;
	ctx.fillRect(0, 0, 1206, 330);
	if (bg) ctx.drawImage(page.querySelector('img')!, 0, -2292 - Number(query.get('raise') ?? 0));
	// The canvas starts 11 points left of the screen and 3 below the strip's top.
	ctx.drawImage(glass, -33, 9);
	const ours = ctx.getImageData(0, 0, 1206, 330).data;
	const sums = { edge: 0, shadow: 0 };
	const counts = { edge: 0, shadow: 0 };
	// Below where the reference app's raised picture ends is the app's own ground, not the page's.
	const end = 328 - Number(query.get('raise') ?? 0);
	for (let row = 0; row < end; row++) {
		const y = row - 9;
		if (y < 0 || y >= glass.height) continue;
		for (let column = 0; column < 1206; column++) {
			const covered = alpha[(y * glass.width + column + 33) * 4 + 3];
			if (covered === 0 || covered === 255) continue;
			const q = (row * 1206 + column) * 4;
			const d = Math.max(
				Math.abs(ours[q] - theirs[q]),
				Math.abs(ours[q + 1] - theirs[q + 1]),
				Math.abs(ours[q + 2] - theirs[q + 2])
			);
			const part = covered > 64 ? 'edge' : 'shadow';
			sums[part] += d;
			counts[part]++;
		}
	}
	return {
		edge: sums.edge / counts.edge,
		shadow: sums.shadow / counts.shadow,
		pixels: counts.edge
	};
}

const frame = () => new Promise((done) => requestAnimationFrame(done));
/** Scrolls what scrolls a step each frame, and waits for the bar to have shown the last. */
async function roll(frames: number, step: number) {
	const scroller = query.has('within') ? page : document.scrollingElement!;
	for (let n = 0; n < frames; n++) {
		scroller.scrollTop += step;
		await frame();
	}
	await frame();
	return bar.copied;
}
/** As `roll`: the milliseconds of each frame the bar spent looking at the page. */
async function rollTime(frames: number, step: number) {
	looks.length = 0;
	await roll(frames, step);
	return [...looks];
}
/** The bar as it is drawn now against itself once the page has been copied afresh. With `?worker=0`. */
async function afresh() {
	const glass = nav.querySelector('canvas')!;
	scratch.width = glass.width;
	scratch.height = glass.height;
	const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
	const read = () => {
		bar.engine!.advance(5);
		bar.engine!.draw();
		ctx.clearRect(0, 0, glass.width, glass.height);
		ctx.drawImage(glass, 0, 0);
		return ctx.getImageData(0, 0, glass.width, glass.height).data;
	};
	const moved = read();
	bar.repaint();
	await frame();
	await frame();
	const fresh = read();
	let sum = 0;
	let count = 0;
	let worst = 0;
	for (let p = 0; p < fresh.length; p += 4) {
		if (fresh[p + 3] < 255) continue;
		const d = Math.max(
			Math.abs(moved[p] - fresh[p]),
			Math.abs(moved[p + 1] - fresh[p + 1]),
			Math.abs(moved[p + 2] - fresh[p + 2])
		);
		sum += d;
		count++;
		if (d > worst) worst = d;
	}
	return { mean: sum / count, worst, count };
}

if (query.get('hold')) {
	bar.engine?.receive({ type: 'down', at: Number(query.get('hold')) });
	if (query.get('drag')) {
		const from = Number(query.get('hold'));
		const to = Number(query.get('drag'));
		for (let n = 1; n <= 4; n++) {
			bar.engine?.advance(0.1);
			bar.engine?.receive({ type: 'move', at: from + ((to - from) * n) / 4 });
		}
	}
	// Long enough for the lens's jelly to be still (a step is a tenth of a second at most).
	for (let n = 0; n < 80; n++) bar.engine?.advance(0.1);
}

function copyTime(times: number) {
	const box = nav.getBoundingClientRect();
	const area = new DOMRect(box.left - 32, box.top - 24, box.width + 64, box.height + 58);
	const canvas = new OffscreenCanvas(Math.round(area.width * 2), Math.round(area.height * 2));
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	const took: number[] = [];
	for (let n = 0; n < times; n++) {
		const before = performance.now();
		paintBackdrop(ctx, area, [page], 2, nav, ground);
		ctx.getImageData(0, 0, 1, 1);
		took.push(performance.now() - before);
	}
	return took;
}

function drawTime(times: number) {
	const engine = bar.engine!;
	const took: number[] = [];
	for (let n = 0; n < times; n++) {
		const before = performance.now();
		engine.draw();
		engine.finish();
		took.push(performance.now() - before);
	}
	return took;
}

function block(milliseconds: number) {
	const until = performance.now() + milliseconds;
	while (performance.now() < until);
}

type Touch = { t: number; type: 'down' | 'move' | 'up' | 'follow'; at?: number };
/**
 * For the film tests: a gesture played by hand (the engine's own clock is stopped), and the
 * bar at each of `times` as PNG in base64. A `follow` touch is the carousel at rest on a tab.
 */
async function film(touches: Touch[], times: number[], hz = 240) {
	const engine = bar.engine!;
	engine.stop();
	const glass = nav.querySelector('canvas')!;
	const strip = new OffscreenCanvas(1206, 330);
	const ctx = strip.getContext('2d')!;
	const sorted = [...touches].sort((a, b) => a.t - b.t);
	let now = Math.min(sorted[0].t, times[0]);
	let next = 0;
	const shots: string[] = [];
	for (const time of times) {
		while (now < time - 1e-9) {
			while (next < sorted.length && sorted[next].t <= now + 1e-9) {
				const touch = sorted[next++];
				if (touch.type === 'follow') {
					engine.receive({ type: 'follow', position: touch.at!, animate: false });
				} else if (touch.type === 'up') engine.receive({ type: 'up', at: touch.at });
				else engine.receive({ type: touch.type, at: touch.at! });
			}
			const until = Math.min(time, next < sorted.length ? sorted[next].t : Infinity);
			const dt = Math.max(1e-6, Math.min(1 / hz, until - now));
			engine.advance(dt);
			now += dt;
		}
		engine.draw();
		ctx.fillStyle = ground;
		ctx.fillRect(0, 0, 1206, 330);
		if (bg) ctx.drawImage(page.querySelector('img')!, 0, -2292 - Number(query.get('raise') ?? 0));
		// The canvas starts 11 points left of the screen and 3 below the strip's top.
		ctx.drawImage(glass, -33, 9);
		const bytes = new Uint8Array(await (await strip.convertToBlob()).arrayBuffer());
		let text = '';
		for (let p = 0; p < bytes.length; p += 0x8000) {
			text += String.fromCharCode(...bytes.subarray(p, p + 0x8000));
		}
		shots.push(btoa(text));
	}
	return shots;
}

Object.assign(window, {
	tabBar,
	bar,
	picked,
	again,
	compare,
	edge,
	tune,
	copyTime,
	drawTime,
	block,
	film,
	roll,
	rollTime,
	afresh
});

if (query.get('show')) {
	const note = document.createElement('pre');
	note.style.cssText =
		'position:fixed;left:16px;top:80px;margin:0;padding:8px;font:14px ui-monospace,monospace;color:#fff;background:#000;z-index:9';
	document.body.append(note);
	const lines: string[] = [];
	const write = () => (note.textContent = [`drawn by: ${bar.mode}`, ...lines.slice(-6)].join('\n'));
	write();
	setInterval(() => {
		void bar.counts().then((counts) => {
			if (counts.frames) {
				lines.push(`${counts.frames} frames/s, longest wait ${counts.worst.toFixed(1)} ms`);
			}
			write();
		});
	}, 1000);
}
void drawn(bar);
