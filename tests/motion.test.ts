import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrange } from '../src/tab-bar/layout.ts';
import { BAR, LENS, LINGER } from '../src/tab-bar/metrics.ts';
import { createMotion } from '../src/tab-bar/motion.ts';
import { LAYOUT, layoutOf, NAMES, play, type Gesture } from './play.ts';

const gestures = JSON.parse(
	readFileSync(new URL('./reference/motion.json', import.meta.url), 'utf8')
) as Gesture[];
const gesture = (name: string) => gestures.find((one) => one.name === name)!;
const middle = (layout: typeof LAYOUT, index: number) =>
	layout.buttons[index].x + layout.buttons[index].width / 2;
const tab = (index: number) => middle(LAYOUT, index);
const rms = (values: number[]) =>
	Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length);

/** How far the model is from Apple's bar over a gesture, in points (root mean square). */
function against(name: string, until = Infinity) {
	const one = gesture(name);
	const samples = one.samples.filter((sample) => sample.t <= until);
	const { frames, picked } = play({ ...one, samples });
	const off = {
		x: [] as number[],
		w: [] as number[],
		h: [] as number[],
		swell: [] as number[],
		left: [] as number[]
	};
	samples.forEach((sample, n) => {
		const frame = frames[n];
		if (sample.x !== undefined && frame.lift > 0.5) off.x.push(frame.x - sample.x);
		if (sample.w !== undefined) off.w.push(frame.w - sample.w);
		if (sample.h !== undefined) off.h.push(frame.h - sample.h);
		if (sample.scale !== undefined) off.swell.push((frame.scale - sample.scale) * LAYOUT.width);
		// The bar's left end: the lean, less half of what the bar has widened by.
		if (sample.lean !== undefined) {
			off.left.push(frame.lean - ((frame.scale - 1) * LAYOUT.width - BAR.swell) / 2 - sample.lean);
		}
	});
	return { off, picked, frames, samples };
}

test('a tap: the lens flies to the tab as Apple’s does, and the bar swells and lets go', () => {
	const { off, picked, frames, samples } = against('tap');
	assert.deepEqual(picked, [2]);
	assert.ok(rms(off.x) < 7, `lens place ${rms(off.x).toFixed(2)}`);
	assert.ok(rms(off.swell) < 1, `swell ${rms(off.swell).toFixed(2)}`);
	// The landing: the capsule comes back as wide as the lens was, about 120 points, and springs to 95.
	const landing = samples
		.map((sample, n) => ({ sample, frame: frames[n] }))
		.filter(({ sample }) => sample.t > 0.2 && sample.w !== undefined);
	assert.ok(landing.length > 8);
	const spread = rms(landing.map(({ sample, frame }) => frame.w - sample.w!));
	assert.ok(spread < 5, `landing width ${spread.toFixed(2)}`);
});

test('a press on another tab: the lens comes to it, tall, then settles', () => {
	const { off, picked } = against('press');
	assert.deepEqual(picked, []);
	assert.ok(rms(off.x) < 7, `lens place ${rms(off.x).toFixed(2)}`);
	assert.ok(rms(off.w) < 4, `lens width ${rms(off.w).toFixed(2)}`);
	assert.ok(rms(off.h) < 4, `lens height ${rms(off.h).toFixed(2)}`);
	assert.ok(rms(off.swell) < 1, `swell ${rms(off.swell).toFixed(2)}`);
});

test('a press beside a tab’s middle: the lens goes to the middle, swings out once and comes to rest', () => {
	const { off, picked, frames, samples } = against('press-off');
	assert.deepEqual(picked, []);
	assert.ok(rms(off.x) < 7, `lens place ${rms(off.x).toFixed(2)}`);
	assert.ok(rms(off.h) < 2.5, `lens height ${rms(off.h).toFixed(2)}`);
	assert.ok(rms(off.swell) < 1, `swell ${rms(off.swell).toFixed(2)}`);
	// Once it has arrived: thin and tall, and from there slowly back, as Apple's.
	const arrived = samples
		.map((sample, n) => ({ sample, frame: frames[n] }))
		.filter(({ sample }) => sample.t > 0.48 && sample.w !== undefined);
	assert.ok(arrived.length > 15);
	const width = rms(arrived.map(({ sample, frame }) => frame.w - sample.w!));
	assert.ok(width < 2, `width once arrived ${width.toFixed(2)}`);

	// The finger is 30 points right of the third tab's middle: the lens is on the middle.
	const motion = createMotion(LAYOUT, 0, () => {});
	motion.down(tab(2) + 30);
	const full = LAYOUT.buttons[2].width + 2 * LENS.lift;
	const widths: number[] = [];
	for (let n = 0; n < 360; n++) {
		motion.advance(1 / 120);
		widths.push(motion.frame().halfWidth * 2 - full);
	}
	assert.ok(Math.abs(motion.frame().x - tab(2)) < 0.05, 'the lens is on the tab’s middle');
	// After its thin swing (half a second in) it is never wider than it rests.
	const after = widths.slice(66);
	assert.ok(Math.min(...after) < -5, 'it swings thin');
	assert.ok(
		Math.max(...after) < 0.3,
		`it does not swing wide again: ${Math.max(...after).toFixed(2)}`
	);
	assert.ok(Math.abs(after.at(-1)!) < 0.3, 'and is at rest three seconds in');
	// Dragged from there, it keeps as far from the finger as it was.
	motion.move(tab(2) + 20);
	for (let n = 0; n < 240; n++) motion.advance(1 / 120);
	assert.ok(
		Math.abs(motion.frame().x - (tab(2) - 10)) < 0.05,
		'it keeps its place under the finger'
	);
});

test('letting go: the bar shrinks back past its size and settles in a third of a second', () => {
	const { off, frames, samples } = against('release');
	assert.ok(rms(off.swell) < 0.7, `swell ${rms(off.swell).toFixed(2)}`);
	const least = Math.min(...frames.map((frame) => frame.scale));
	assert.ok(least < 1 && least > 0.99, `undershoot ${least}`);
	const late = frames.filter((_, n) => samples[n].t > 0.4);
	assert.ok(late.every((frame) => Math.abs(frame.scale - 1) < 0.002));
});

test('a steady drag: the lens keeps a little behind the finger, and the bar goes after it', () => {
	const { off } = against('drag', 2.15);
	assert.ok(rms(off.x) < 6, `lens place ${rms(off.x).toFixed(2)}`);
	assert.ok(rms(off.w) < 3, `lens width ${rms(off.w).toFixed(2)}`);
	assert.ok(rms(off.h) < 3.5, `lens height ${rms(off.h).toFixed(2)}`);
	assert.ok(rms(off.left) < 0.3, `the bar's left end ${rms(off.left).toFixed(2)}`);
});

/**
 * Apple's taps, filmed with the finger's own times (`tap-…`): from which tab
 * to which, and how long the finger was down. When the finger came down is
 * known to a frame of the film, so the model is read at the best of five
 * moments within one either way.
 */
const TAPS = gestures.filter((one) => one.name.startsWith('tap-'));
const SHIFTS = [-1 / 60, -1 / 120, 0, 1 / 120, 1 / 60];

function tapped(one: Gesture, shift: number) {
	const samples = one.samples.map((sample) => ({ ...sample, t: sample.t - shift }));
	const { frames, picked } = play({ ...one, samples });
	const x: number[] = [];
	const w: number[] = [];
	const h: number[] = [];
	const swell: number[] = [];
	samples.forEach((sample, n) => {
		const frame = frames[n];
		if (sample.lit && sample.x !== undefined) x.push(frame.x - sample.x);
		if (sample.lit && sample.w !== undefined) w.push(frame.w - sample.w);
		if (sample.h !== undefined) h.push(frame.h - sample.h);
		swell.push((frame.scale - sample.scale!) * LAYOUT.width);
	});
	// The lens goes out between Apple's last lit frame and the next; ours when its rim is half out.
	const lit = samples.filter((sample) => sample.lit).map((sample) => sample.t);
	const last = Math.max(...lit);
	const next = Math.min(...samples.filter((sample) => sample.t > last).map((sample) => sample.t));
	const ours = samples.find((sample, n) => sample.t > 0.1 && frames[n].rim < 0.5)!.t;
	return { x, w, h, swell, out: ours - (last + next) / 2, picked, frames, samples };
}

for (const one of TAPS) {
	test(`${one.name}: ${one.about}`, () => {
		const tries = SHIFTS.map((shift) => tapped(one, shift));
		const best = tries.reduce((a, b) => (rms(b.x) + rms(b.w) < rms(a.x) + rms(a.w) ? b : a));
		const to = one.touches[0].at!;
		const index = [0, 1, 2, 3].reduce((a, b) =>
			Math.abs(tab(b) - to) < Math.abs(tab(a) - to) ? b : a
		);
		assert.deepEqual(best.picked, index === one.selected ? [] : [index]);
		// In flight the lens goes 15 points in a frame of the film, and the film repeats frames.
		assert.ok(rms(best.x) < 11, `lens place ${rms(best.x).toFixed(2)}`);
		// At the bar's end the film cannot tell the lens's edge from the bar's.
		if (index !== one.selected) {
			assert.ok(rms(best.w) < 4.5, `lens width ${rms(best.w).toFixed(2)}`);
		}
		if (best.h.length) assert.ok(rms(best.h) < 4, `lens height ${rms(best.h).toFixed(2)}`);
		assert.ok(rms(best.swell) < 1.4, `swell ${rms(best.swell).toFixed(2)}`);
		assert.ok(
			Math.abs(best.out) < 0.04,
			`the lens goes out ${(best.out * 1000).toFixed(0)} ms off`
		);
	});
}

test('after a tap the capsule comes back as wide as the lens was, and springs to its size', () => {
	const off: number[] = [];
	for (const one of TAPS) {
		const { frames } = play(one);
		const last = Math.max(...one.samples.filter((sample) => sample.lit).map((sample) => sample.t));
		one.samples.forEach((sample, n) => {
			if (sample.w === undefined || sample.t <= last) return;
			// The film's measure of a resting capsule is 93.3 points wide, not 95.
			off.push(frames[n].w - 1.7 * (1 - frames[n].lift) - sample.w);
		});
	}
	assert.ok(off.length > 80);
	assert.ok(rms(off) < 3, `capsule width ${rms(off).toFixed(2)}`);
});

/**
 * Apple's bar with the Russian names, whose tabs are unequal: 83 1/3, 119,
 * 82 and 96 points wide. The finger's times in these films are not known:
 * they are set where the bar's swelling and the lens's place fit best.
 */
const RU = layoutOf('ru');
const ru = (index: number) => middle(RU, index);

for (const one of gestures.filter((one) => one.name.startsWith('ru-tap-'))) {
	test(`${one.name}: ${one.about}`, () => {
		const tries = SHIFTS.map((shift) => tapped(one, shift));
		const best = tries.reduce((a, b) => (rms(b.x) + rms(b.w) < rms(a.x) + rms(a.w) ? b : a));
		const to = one.touches[0].at!;
		const index = [0, 1, 2, 3].reduce((a, b) =>
			Math.abs(ru(b) - to) < Math.abs(ru(a) - to) ? b : a
		);
		assert.deepEqual(best.picked, [index]);
		assert.ok(rms(best.x) < 7, `lens place ${rms(best.x).toFixed(2)}`);
		// The lens changes width on its way: narrower at once, wider only over the wider tab.
		assert.ok(rms(best.w) < 5.5, `lens width ${rms(best.w).toFixed(2)}`);
		assert.ok(rms(best.swell) < 1.4, `swell ${rms(best.swell).toFixed(2)}`);
		assert.ok(
			Math.abs(best.out) < 0.05,
			`the lens goes out ${(best.out * 1000).toFixed(0)} ms off`
		);
		// The capsule that comes back springs to its tab's width.
		const last = Math.max(...best.samples.filter((sample) => sample.lit).map((sample) => sample.t));
		const landing = best.samples
			.map((sample, n) => ({ sample, frame: best.frames[n] }))
			.filter(({ sample }) => sample.t > last && sample.w !== undefined);
		assert.ok(landing.length > 15);
		const spread = rms(landing.map(({ sample, frame }) => frame.w - sample.w!));
		assert.ok(spread < 6, `capsule width ${spread.toFixed(2)}`);
		assert.equal(best.frames.at(-1)!.wide.toFixed(1), RU.buttons[index].width.toFixed(1));
	});
}

for (const [name, wide] of [
	['flick', 3.5],
	['ru-flick', 4]
] as const) {
	test(`${name}: ${gesture(name).about}`, () => {
		const { off, picked } = against(name);
		assert.deepEqual(picked, []);
		assert.ok(rms(off.x) < 3, `lens place ${rms(off.x).toFixed(2)}`);
		assert.ok(rms(off.w) < wide, `lens width ${rms(off.w).toFixed(2)}`);
	});
}

test('a flick to the right widens the lens and then thins it; one to the left, the other way round', () => {
	const { frames, samples } = against('flick');
	const rest = LAYOUT.buttons[1].width + 2 * LENS.lift;
	const during = (from: number, to: number) =>
		frames.filter((_, n) => samples[n].t >= from && samples[n].t <= to).map((frame) => frame.w);
	// The finger goes right at 0 and back at 1.7 s.
	assert.ok(Math.max(...during(0, 0.3)) > rest + 4, `${Math.max(...during(0, 0.3))}`);
	assert.ok(Math.min(...during(0.3, 0.8)) < rest - 2, `${Math.min(...during(0.3, 0.8))}`);
	assert.ok(Math.min(...during(1.7, 2)) < rest - 4, `${Math.min(...during(1.7, 2))}`);
	assert.ok(Math.max(...during(2, 2.5)) > rest + 2, `${Math.max(...during(2, 2.5))}`);
});

test('unequal tabs: a touch is on the first button it lies in, and all over its own on the selected one', () => {
	// Along Apple's bar with the Russian names: which tab was selected, where it was tapped, what was picked.
	for (const [selected, at, expected] of [
		[3, 263, 3],
		[3, 259, 2],
		[1, 269, 2],
		[3, 194, 1],
		[3, 190, 1],
		[3, 204, 2]
	] as const) {
		const picked: number[] = [];
		const motion = createMotion(RU, selected, (index) => picked.push(index));
		motion.down(at);
		motion.advance(0.04);
		motion.up(at);
		settle(motion);
		assert.deepEqual(picked, expected === selected ? [] : [expected], `${selected} at ${at}`);
		assert.equal(motion.frame().x, ru(expected));
		assert.equal(motion.frame().halfWidth * 2, RU.buttons[expected].width);
	}
	// Pressed on its own tab and dragged over the next one's button, the lens is still its own tab's.
	const picked: number[] = [];
	const motion = createMotion(RU, 1, (index) => picked.push(index));
	motion.down(95);
	settle(motion, 1);
	motion.move(165);
	settle(motion, 2);
	assert.ok(Math.abs(motion.frame().wide - RU.buttons[1].width) < 0.01, `${motion.frame().wide}`);
	motion.up(165);
	settle(motion);
	assert.deepEqual(picked, []);
});

test('unequal tabs: under a finger the lens takes the width of the tab the finger is on', () => {
	const motion = createMotion(RU, 1, () => {});
	motion.down(ru(1));
	settle(motion, 1);
	assert.ok(Math.abs(motion.frame().halfWidth * 2 - (RU.buttons[1].width + 2 * LENS.lift)) < 0.05);
	motion.move(ru(2));
	// A quarter of a second on it is nearly the other tab's width; the jelly rings longer.
	motion.advance(0.1);
	motion.advance(0.1);
	motion.advance(0.05);
	assert.ok(Math.abs(motion.frame().wide - RU.buttons[2].width) < 1, `${motion.frame().wide}`);
	settle(motion);
	assert.ok(Math.abs(motion.frame().x - ru(2)) < 0.05);
	assert.ok(Math.abs(motion.frame().halfWidth * 2 - (RU.buttons[2].width + 2 * LENS.lift)) < 0.05);
});

test('unequal tabs: a lens that flies is narrow at once, and wider only once it is over the wider tab', () => {
	// From the first tab to the second, the widest: no wider until it has left its own button.
	const wider = run(0, [{ t: 0, type: 'down', at: ru(1) }], 2, 'ru');
	const edge = RU.buttons[0].x + RU.buttons[0].width;
	const before = wider.frames.filter((frame) => frame.x < edge);
	assert.ok(before.length > 10);
	assert.ok(before.every((frame) => Math.abs(frame.wide - RU.buttons[0].width) < 0.01));
	assert.ok(Math.abs(wider.at(2).wide - RU.buttons[1].width) < 0.05);
	// From the second to the fourth, narrower: narrowing from the start, and never wider again.
	const narrower = run(1, [{ t: 0, type: 'down', at: ru(3) }], 2, 'ru');
	assert.ok(narrower.at(0.06).wide < RU.buttons[1].width - 5, `${narrower.at(0.06).wide}`);
	narrower.frames.forEach((frame, n) => {
		if (n) assert.ok(frame.wide <= narrower.frames[n - 1].wide + 0.3, `wider again at ${n}`);
	});
	assert.ok(Math.abs(narrower.at(2).wide - RU.buttons[3].width) < 0.05);
});

test('unequal tabs: the carousel between two of them makes the capsule as wide as its place between', () => {
	const motion = createMotion(RU, 1, () => {});
	motion.follow(1.5, false);
	assert.equal(motion.frame().x, (ru(1) + ru(2)) / 2);
	assert.equal(motion.frame().halfWidth * 2, (RU.buttons[1].width + RU.buttons[2].width) / 2);
	motion.follow(2, false);
	assert.equal(motion.frame().halfWidth * 2, RU.buttons[2].width);
	assert.equal(motion.frame().lift, 0);
});

/** A gesture of our own, read every 1/240 s: `at(seconds)` is the frame then. */
function run(
	selected: number,
	touches: Gesture['touches'],
	seconds: number,
	names?: Gesture['names']
) {
	const samples = Array.from({ length: Math.round(seconds * 240) + 1 }, (_, n) => ({ t: n / 240 }));
	const { frames, picked, motion } = play({
		name: '',
		about: '',
		selected,
		names,
		touches,
		samples
	});
	return { frames, picked, motion, at: (time: number) => frames[Math.round(time * 240)] };
}

test('a tap, step by step: glass at once, large later, its rim out all at once, filled again last', () => {
	const { at, frames, picked, motion } = run(
		0,
		[
			{ t: 0, type: 'down', at: tab(2) },
			{ t: 0.03, type: 'up' }
		],
		3
	);
	assert.deepEqual(picked, [2]);
	// Glass before it is large, and its fill gone soon after.
	assert.ok(at(0.04).glass > 0.5 && at(0.04).lift < 0.5, `${at(0.04).glass} ${at(0.04).lift}`);
	assert.ok(at(0.08).fill < 0.25, `${at(0.08).fill}`);
	assert.ok(at(0.2).lift > 0.95 && at(0.2).rim > 0.95 && at(0.2).fill < 0.01);
	// It stays glass until after it has arrived, however short the tap.
	const out = LINGER.base + LINGER.tab * 2;
	assert.ok(at(out - 0.01).rim > 0.95, 'lit until then');
	assert.ok(Math.abs(at(out - 0.01).x - tab(2)) < 12, 'and nearly there');
	// The rim goes in a frame or two; the glass is bare a moment more.
	assert.ok(at(out + 0.03).rim < 0.2, `${at(out + 0.03).rim}`);
	assert.ok(at(out + 0.03).fill < 0.05 && at(out + 0.03).glass > 0.9);
	// The fill comes back in two steps: most of it, then the rest.
	assert.ok(Math.abs(at(out + 0.1).fill - LENS.half) < 0.1, `${at(out + 0.1).fill}`);
	assert.ok(at(out + 0.25).fill > 0.95, `${at(out + 0.25).fill}`);
	assert.ok(at(out + 0.25).glass < 0.1);
	// Nothing jumps on the way: no frame is far from the one before.
	frames.forEach((frame, n) => {
		if (!n) return;
		const before = frames[n - 1];
		assert.ok(Math.abs(frame.x - before.x) < 6, `x at ${n}`);
		assert.ok(
			Math.abs(frame.w - before.w) < 1.5 && Math.abs(frame.h - before.h) < 1.5,
			`size at ${n}`
		);
		assert.ok(Math.abs(frame.fill - before.fill) < 0.12, `fill at ${n}`);
		assert.ok(Math.abs(frame.glass - before.glass) < 0.15, `glass at ${n}`);
	});
	assert.ok(motion.still);
});

test('a lens pressed where it is loses its fill as slowly as it lifts', () => {
	const { at } = run(1, [{ t: 0, type: 'down', at: tab(1) }], 0.5);
	assert.ok(at(0.06).fill > 0.4, `${at(0.06).fill}`);
	assert.ok(at(0.2).fill < 0.05, `${at(0.2).fill}`);
});

test('let go after a long hold, the rim goes out at once and the lens sinks after', () => {
	const { at } = run(
		1,
		[
			{ t: 0, type: 'down', at: tab(1) },
			{ t: 1, type: 'up' }
		],
		2
	);
	assert.ok(at(0.99).rim > 0.99);
	assert.ok(at(1.04).rim < 0.2 && at(1.04).lift > 0.6, `${at(1.04).rim} ${at(1.04).lift}`);
	assert.ok(at(1.4).lift < 0.02 && at(1.4).fill > 0.95);
});

test('the light in the glass is under the finger, and fades when it lifts', () => {
	const { at } = run(
		0,
		[
			{ t: 0, type: 'down', at: tab(2) + 20 },
			{ t: 0.3, type: 'move', at: tab(1) },
			{ t: 0.5, type: 'up' }
		],
		2
	);
	assert.equal(at(0.01).glowAt, tab(2) + 20);
	assert.ok(at(0.08).glow > 0.9, `${at(0.08).glow}`);
	assert.equal(at(0.31).glowAt, tab(1));
	assert.ok(at(0.6).glow > 0.2 && at(0.6).glow < 0.8, `${at(0.6).glow}`);
	assert.ok(at(1.9).glow < 1e-3);
});

test('a dragged lens is flat as it sets off and stands tall as it stops', () => {
	const { frames, samples } = against('drag', 2.15);
	const rest = LENS.height + 2 * LENS.lift;
	const during = (from: number, to: number) =>
		frames.filter((_, n) => samples[n].t >= from && samples[n].t <= to).map((frame) => frame.h);
	assert.ok(Math.min(...during(0.1, 0.4)) < rest - 3, `${Math.min(...during(0.1, 0.4))}`);
	// The finger stops a second in; Apple's lens is tallest 0.28 s later.
	assert.ok(Math.max(...during(1.15, 1.45)) > rest + 3, `${Math.max(...during(1.15, 1.45))}`);
	assert.ok(during(2, 2.15).every((h) => Math.abs(h - rest) < 1));
});

test('a tap answered by the carousel coming to the tab does not cut the flight short', () => {
	const picked: number[] = [];
	const motion = createMotion(LAYOUT, 0, (index) => picked.push(index));
	motion.down(tab(3));
	motion.advance(0.03);
	motion.up();
	// The page shows the picked card at once, and says so.
	motion.follow(picked[0], false);
	motion.advance(0.05);
	const early = motion.frame();
	assert.ok(early.x < tab(2), `still on its way: ${early.x}`);
	assert.ok(early.glass > 0.5);
	motion.follow(3, false);
	motion.advance(0.1);
	assert.ok(motion.frame().x < tab(3) - 5 && motion.frame().rim > 0.5);
	settle(motion);
	assert.equal(motion.frame().x, tab(3));
	assert.ok(motion.still);
});

const settle = (motion: ReturnType<typeof createMotion>, seconds = 3, hz = 120) => {
	for (let n = 0; n < seconds * hz; n++) motion.advance(1 / hz);
};

test('the lens at rest is the capsule; held, it is Apple’s lens under the finger', () => {
	const motion = createMotion(LAYOUT, 1, () => {});
	const rest = motion.frame();
	assert.equal(rest.x, tab(1));
	assert.equal(rest.halfWidth * 2, LAYOUT.buttons[1].width);
	assert.equal(rest.halfWidth * 2, 95);
	assert.equal(rest.halfHeight * 2, LENS.height);
	assert.equal(rest.scale, 1);
	assert.equal(rest.lift, 0);
	motion.down(tab(1) + 10);
	settle(motion);
	const held = motion.frame();
	assert.ok(Math.abs(held.x - tab(1)) < 0.05, 'a finger on the lens holds it where it is');
	assert.ok(Math.abs(held.halfWidth * 2 - (rest.halfWidth * 2 + 2 * LENS.lift)) < 0.05);
	assert.ok(Math.abs(held.halfHeight * 2 - (LENS.height + 2 * LENS.lift)) < 0.05);
	assert.ok(Math.abs(held.scale - (1 + BAR.swell / LAYOUT.width)) < 1e-4);
	assert.ok(!motion.still, 'a held bar is not at rest');
});

test('lifting the finger picks the tab under it, once, and the bar comes to rest', () => {
	for (const [from, at, expected] of [
		[0, tab(2) - 30, 2],
		// Where the second tab's button lies over the third's, the second is under the finger.
		[0, tab(1) + 44, 1],
		[3, -40, 0],
		[1, 900, 3]
	] as const) {
		const picked: number[] = [];
		const motion = createMotion(LAYOUT, from, (index) => picked.push(index));
		motion.down(tab(from));
		motion.advance(0.1);
		motion.move(at);
		motion.advance(0.2);
		motion.up(at);
		settle(motion);
		assert.deepEqual(picked, [expected]);
		assert.ok(motion.still);
		assert.equal(motion.frame().x, tab(expected));
		assert.equal(motion.frame().lift, 0);
	}
});

test('a tap on the selected tab picks nothing, and says the tab was tapped again', () => {
	const picked: number[] = [];
	const again: number[] = [];
	const motion = createMotion(
		LAYOUT,
		2,
		(index) => picked.push(index),
		(index) => again.push(index)
	);
	motion.down(tab(2));
	motion.advance(0.05);
	motion.up();
	settle(motion);
	assert.deepEqual(picked, []);
	assert.deepEqual(again, [2]);
	assert.ok(motion.still);
	// Taken to another tab and brought back, it is let go on its own tab all the same.
	motion.down(tab(2));
	motion.move(tab(0));
	motion.advance(0.2);
	motion.move(tab(2));
	motion.advance(0.2);
	motion.up();
	settle(motion);
	assert.deepEqual([picked, again], [[], [2, 2]]);
	// A tab picked is not a tab tapped again; the next tap on it is.
	motion.down(tab(1));
	motion.advance(0.05);
	motion.up();
	settle(motion);
	assert.deepEqual([picked, again], [[1], [2, 2]]);
	motion.down(tab(1));
	motion.advance(0.05);
	motion.up();
	settle(motion);
	assert.deepEqual([picked, again], [[1], [2, 2, 1]]);
	// A touch taken away says nothing.
	motion.down(tab(1));
	motion.advance(0.05);
	motion.cancel();
	settle(motion);
	assert.deepEqual([picked, again], [[1], [2, 2, 1]]);
});

test('past the end tabs the lens gives a little and no more', () => {
	const motion = createMotion(LAYOUT, 3, () => {});
	motion.down(tab(3));
	motion.move(5000);
	settle(motion);
	const over = motion.frame().x - tab(3);
	assert.ok(over > 0 && over <= LENS.overrun + 0.01, `${over}`);
});

test('a touch taken away puts the lens back and picks nothing', () => {
	const picked: number[] = [];
	const motion = createMotion(LAYOUT, 0, (index) => picked.push(index));
	motion.down(tab(0));
	motion.move(tab(3));
	motion.advance(0.3);
	motion.cancel();
	settle(motion);
	assert.deepEqual(picked, []);
	assert.equal(motion.frame().x, tab(0));
	assert.ok(motion.still);
});

test('a tab selected from outside while a finger holds the lens is what the finger is held against', () => {
	const picked: number[] = [];
	const again: number[] = [];
	const make = () =>
		createMotion(
			LAYOUT,
			0,
			(index) => picked.push(index),
			(index) => again.push(index)
		);
	// The finger lets go where it came down, on what is no longer the selected tab: that is a pick.
	let motion = make();
	motion.down(tab(0));
	motion.follow(3, true);
	motion.up(tab(0));
	assert.deepEqual([picked, again], [[0], []]);
	// The touch is taken away: the lens goes to the tab selected meanwhile.
	motion = make();
	motion.down(tab(0));
	motion.follow(3, true);
	motion.cancel();
	settle(motion);
	assert.equal(motion.frame().x, tab(3));
});

test('quick taps one after another each pick their tab and nothing is left moving', () => {
	const picked: number[] = [];
	const motion = createMotion(LAYOUT, 0, (index) => picked.push(index));
	for (const index of [1, 3, 0, 2, 2, 1]) {
		motion.down(tab(index));
		motion.advance(0.03);
		motion.up(tab(index));
		motion.advance(0.05);
	}
	settle(motion);
	assert.deepEqual(picked, [1, 3, 0, 2, 1]);
	assert.ok(motion.still);
	const frame = motion.frame();
	assert.equal(frame.x, tab(1));
	assert.equal(frame.scale, 1);
	assert.equal(frame.lift, 0);
});

test('the motion is the same whatever the frame rate', () => {
	const at = (hz: number) => play(gesture('press'), hz).frames;
	const fine = at(960);
	for (const hz of [60, 120]) {
		const coarse = at(hz);
		const worst = Math.max(...coarse.map((frame, n) => Math.abs(frame.x - fine[n].x)));
		// The lens is caught by the finger a frame sooner or later: a point at most.
		assert.ok(worst < 1.5, `${hz} Hz: ${worst.toFixed(3)} points`);
		const tall = Math.max(...coarse.map((frame, n) => Math.abs(frame.h - fine[n].h)));
		assert.ok(tall < 1, `${hz} Hz height: ${tall.toFixed(3)}`);
	}
});

test('a late frame is not one long jump', () => {
	const motion = createMotion(LAYOUT, 0, () => {});
	motion.down(tab(3));
	motion.advance(5);
	const frame = motion.frame();
	assert.ok(frame.x < tab(3), 'five seconds late is still on its way');
	assert.ok(Number.isFinite(frame.halfWidth) && frame.halfWidth > 30 && frame.halfWidth < 80);
});

test('with less motion asked for, everything is at once where it was going', () => {
	const picked: number[] = [];
	const motion = createMotion(LAYOUT, 0, (index) => picked.push(index));
	motion.down(tab(2));
	motion.settle();
	assert.ok(Math.abs(motion.frame().x - tab(2)) < 1e-9);
	motion.up(tab(2));
	motion.settle();
	assert.deepEqual(picked, [2]);
	assert.ok(motion.still);
	assert.equal(motion.frame().lift, 0);
	assert.equal(motion.frame().scale, 1);
});

test('the carousel moves the capsule without lifting it, and a link flies the lens', () => {
	const motion = createMotion(LAYOUT, 0, () => {});
	motion.follow(1.5, false);
	assert.equal(motion.frame().x, (tab(1) + tab(2)) / 2);
	assert.equal(motion.frame().lift, 0);
	motion.follow(2, false);
	motion.advance(0.1);
	motion.follow(0, true);
	motion.advance(0.08);
	assert.ok(motion.frame().lift > 0.3, 'lifted on its way');
	settle(motion);
	assert.equal(motion.frame().x, tab(0));
	assert.ok(motion.still);
});

test('a bar made wider keeps the lens on its tab', () => {
	const motion = createMotion(LAYOUT, 2, () => {});
	const wider = { width: 500, buttons: arrange(500, NAMES.en) };
	motion.resize(wider);
	settle(motion, 1);
	assert.ok(Math.abs(motion.frame().x - middle(wider, 2)) < 1e-6);
	assert.equal(motion.frame().halfWidth * 2, wider.buttons[2].width);
});
