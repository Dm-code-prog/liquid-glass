// Benchmarks of the tab bar (`pnpm bench`): it fails when a budget is passed.
// Chrome draws with the Mac's graphics card; for the second column the
// processor is slowed four times over, which is about an iPhone's share.
import { serve, chrome, open } from './serve.mjs';
import { arrange } from '../src/tab-bar/layout.ts';
import { createMotion } from '../src/tab-bar/motion.ts';

/** A frame at 120 Hz has 8.3 ms; the bar may take this much of it. */
const BUDGET = { draw: 4, copy: 8, scroll: 2, beat: 110, gap: 25, busy: 30 };

const stats = (values) => {
	const sorted = [...values].sort((a, b) => a - b);
	const mean = values.reduce((a, b) => a + b, 0) / values.length;
	return { mean, p95: sorted[Math.floor(sorted.length * 0.95)], worst: sorted.at(-1) };
};
const ms = (value) => value.toFixed(2).padStart(6);
const rows = [];
const failures = [];
const row = (name, value, budget, ok) => {
	rows.push([name, value, budget]);
	if (!ok) failures.push(name);
};

const server = await serve();
const browser = await chrome({ gpu: true });

async function throttled(page, rate, run) {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setCPUThrottlingRate', { rate });
	try {
		return await run();
	} finally {
		await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
	}
}

for (const [name, query] of [
	['a frame at rest', { bg: 'checker', worker: 0, raise: 32 }],
	['a frame with the lens lifted', { bg: 'checker', worker: 0, raise: 32, hold: 137.25 }]
]) {
	const { page, context } = await open(browser, server.base, query);
	await page.evaluate(() => window.drawTime(50));
	const full = stats(await page.evaluate(() => window.drawTime(300)));
	const slow = stats(await throttled(page, 4, () => page.evaluate(() => window.drawTime(300))));
	row(
		name,
		`${ms(full.mean)} ms  (p95 ${ms(full.p95)})   slowed 4x: ${ms(slow.mean)} ms  (p95 ${ms(slow.p95)})`,
		`p95 under ${BUDGET.draw} ms`,
		slow.p95 < BUDGET.draw
	);
	await context.close();
}

// A copy is made when the page changes, never while a finger is down.
{
	const { page, context } = await open(browser, server.base, {
		bg: 'checker',
		worker: 0,
		raise: 32
	});
	await page.evaluate(() => window.copyTime(10));
	const full = stats(await page.evaluate(() => window.copyTime(100)));
	const slow = stats(await throttled(page, 4, () => page.evaluate(() => window.copyTime(100))));
	row(
		'a copy of the page',
		`${ms(full.mean)} ms  (p95 ${ms(full.p95)})   slowed 4x: ${ms(slow.mean)} ms  (p95 ${ms(slow.p95)})`,
		`p95 under ${BUDGET.copy} ms`,
		slow.p95 < BUDGET.copy
	);
	await context.close();
}

// A page of nine thousand elements scrolling 7 points a frame: its copy is moved, and made anew now and then.
{
	const { page, context } = await open(browser, server.base, { feed: 3000 });
	await page.evaluate(() => window.rollTime(30, 7));
	await page.waitForTimeout(600);
	const mean = (values) => values.reduce((a, b) => a + b, 0) / 150;
	const full = await page.evaluate(() => window.rollTime(150, 7));
	const slow = await throttled(page, 4, () => page.evaluate(() => window.rollTime(150, 7)));
	row(
		'a frame of a long page scrolling',
		`${ms(mean(full))} ms  (worst ${ms(Math.max(...full))})   slowed 4x: ${ms(mean(slow))} ms  (worst ${ms(Math.max(...slow))})`,
		`under ${BUDGET.scroll} ms`,
		mean(slow) < BUDGET.scroll
	);
	await context.close();
}

{
	const { page, context } = await open(browser, server.base, { bg: 'checker', raise: 32, beat: 1 });
	const y = 874 - 21 - 31;
	await page.mouse.move(72, y);
	await page.mouse.down();
	await page.waitForTimeout(300);
	await page.evaluate(() => window.bar.counts());
	const started = Date.now();
	for (let n = 0; Date.now() - started < 1000; n++) {
		await page.mouse.move(72 + 257 * (0.5 - 0.5 * Math.cos((Date.now() - started) / 160)), y);
	}
	const took = (Date.now() - started) / 1000;
	const counts = await page.evaluate(() => window.bar.counts());
	const rate = counts.frames / took;
	row(
		"the worker's beat while dragging",
		`${rate.toFixed(0).padStart(4)} frames a second, the longest wait ${counts.worst.toFixed(1)} ms, ${(counts.spent / counts.frames).toFixed(2)} ms of script a frame`,
		`over ${BUDGET.beat}, waits under ${BUDGET.gap} ms`,
		rate > BUDGET.beat && counts.worst < BUDGET.gap
	);

	await page.mouse.move(72, y);
	await page.waitForTimeout(50);
	await page.mouse.move(329, y);
	const busy = await page.evaluate(async () => {
		await window.bar.counts();
		window.block(300);
		return window.bar.counts();
	});
	row(
		'frames while the page is stuck for 300 ms',
		`${String(busy.frames).padStart(4)} frames, the longest wait ${busy.worst.toFixed(1)} ms`,
		`${BUDGET.busy} or more`,
		busy.frames >= BUDGET.busy
	);
	await page.mouse.up();
	await context.close();
}

await browser.close();
await server.close();

{
	const motion = createMotion(
		// The Russian names: four unequal tabs.
		{ width: 360, buttons: arrange(360, [43 + 1 / 3, 79, 26 + 1 / 3, 56]) },
		0,
		() => {}
	);
	motion.down(300);
	const before = performance.now();
	const steps = 200_000;
	for (let n = 0; n < steps; n++) {
		if (n % 240 === 0) motion.move(40 + ((n * 7) % 280));
		motion.advance(1 / 120);
	}
	const each = ((performance.now() - before) / steps) * 1000;
	row('one step of the motion', `${each.toFixed(2).padStart(6)} µs`, 'under 20 µs', each < 20);
}

const wide = Math.max(...rows.map(([name]) => name.length));
for (const [name, value, budget] of rows) {
	console.log(
		`${failures.includes(name) ? '✖' : '✔'} ${name.padEnd(wide)}  ${value}   [${budget}]`
	);
}
if (failures.length) {
	console.error(`\nOver budget: ${failures.join(', ')}`);
	process.exit(1);
}
