import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, hug, parts } from '../src/tab-bar/layout.ts';
import { NAMES } from './play.ts';

/**
 * UIKit's own frames for the tabs' buttons (`_UITabButton` in the reference app's view
 * tree), as `[x, width]`, on four iPhones' bars: 17e (348 wide), 17 Pro (360), Air (378)
 * and 17 Pro Max (398). `names` are the labels' widths in the same tree.
 */
const LONG = [44, 101 + 1 / 3, 28, 41 + 1 / 3];
const SHORT = [13 + 2 / 3, 14, 10 + 1 / 3, 14];
const APPLE: [about: string, width: number, names: number[], buttons: [number, number][]][] = [
	['English', 360, NAMES.en, [0, 1, 2, 3].map((n) => [4 + (85 + 2 / 3) * n, 95])],
	['English, 17e', 348, NAMES.en, [0, 1, 2, 3].map((n) => [4 + 82.111 * n, 93.667])],
	['English, Air', 378, NAMES.en, [0, 1, 2, 3].map((n) => [4 + 90.167 * n, 99.5])],
	['English, Pro Max', 398, NAMES.en, [0, 1, 2, 3].map((n) => [4 + 95.167 * n, 104.5])],
	// prettier-ignore
	['French', 360, NAMES.fr, [[4, 90], [87.111, 112.333], [192.556, 85], [270.667, 85.333]]],
	// prettier-ignore
	['French, 17e', 348, NAMES.fr, [[4, 82], [85.778, 104.333], [189.889, 77], [266.667, 77.333]]],
	// prettier-ignore
	['French, Air', 378, NAMES.fr, [[4, 90], [93.111, 112.333], [204.556, 85], [288.667, 85.333]]],
	['French, Pro Max', 398, NAMES.fr, [0, 1, 2, 3].map((n) => [4 + 92.556 * n, 112.333])],
	// prettier-ignore
	['Russian', 360, NAMES.ru, [[4, 83.333], [77.889, 119], [187.444, 82], [260, 96]]],
	// prettier-ignore
	['Russian, 17e', 348, NAMES.ru, [[4, 75.333], [76.556, 111], [184.778, 74], [256, 88]]],
	// prettier-ignore
	['Russian, Air', 378, NAMES.ru, [[4, 83.333], [83.889, 119], [199.444, 82], [278, 96]]],
	// prettier-ignore
	['Russian, Pro Max', 398, NAMES.ru, [[4, 83.333], [90.556, 119], [212.778, 82], [298, 96]]],
	// prettier-ignore
	['one long name', 360, LONG, [[4, 76], [78.222, 133.333], [209.778, 74], [282, 74]]],
	['four short names', 360, SHORT, [0, 1, 2, 3].map((n) => [4 + (84 + 2 / 3) * n, 98])]
];

for (const [about, width, names, buttons] of APPLE) {
	test(`the tabs' buttons are where UIKit puts them: ${about}`, () => {
		const ours = arrange(width, names);
		assert.equal(ours.length, buttons.length);
		ours.forEach((button, index) => {
			const [x, wide] = buttons[index];
			assert.ok(Math.abs(button.x - x) < 2e-3, `tab ${index} starts at ${button.x}, not ${x}`);
			assert.ok(
				Math.abs(button.width - wide) < 2e-3,
				`tab ${index} is ${button.width} wide, not ${wide}`
			);
		});
	});
}

/**
 * Bars of up to three tabs, which UIKit makes only as wide as they need: the room the
 * screen leaves (17 Pro 360, 17 Pro Max 398), the names, the bar's width, and its equal
 * buttons as `[how far apart, how wide]`.
 */
const FEW: [about: string, room: number, names: number[], wide: number, each: [number, number]][] =
	[
		['three English names', 360, [28, 53 + 2 / 3, 24 + 2 / 3], 274, [86, 94]],
		['three English names, Pro Max', 398, [28, 53 + 2 / 3, 24 + 2 / 3], 274, [86, 94]],
		['three French names', 360, [45, 72 + 1 / 3, 41 + 2 / 3], 329, [104 + 1 / 3, 112 + 1 / 3]],
		[
			'three French names, Pro Max',
			398,
			[45, 72 + 1 / 3, 41 + 2 / 3],
			329,
			[104 + 1 / 3, 112 + 1 / 3]
		],
		['three short names', 360, [7 + 1 / 3, 7, 7 + 2 / 3], 274, [86, 94]],
		['two names', 360, [28, 53 + 2 / 3], 188, [86, 94]],
		['one name', 360, [28], 102, [86, 94]],
		[
			'three, one too long for the screen',
			360,
			[28, 100 + 2 / 3, 24 + 2 / 3],
			360,
			[114 + 2 / 3, 122 + 2 / 3]
		]
	];

for (const [about, room, names, wide, [apart, each]] of FEW) {
	test(`a bar of few tabs is as wide as UIKit makes it: ${about}`, () => {
		const ours = Math.min(hug(names)!, room);
		assert.ok(Math.abs(ours - wide) < 2e-3, `the bar is ${ours} wide, not ${wide}`);
		arrange(ours, names).forEach((button, index) => {
			const x = 4 + apart * index;
			assert.ok(Math.abs(button.x - x) < 2e-3, `tab ${index} starts at ${button.x}, not ${x}`);
			assert.ok(Math.abs(button.width - each) < 2e-3, `tab ${index} is ${button.width} wide`);
		});
	});
}

test('a bar of four tabs or more takes all the room it is given', () => {
	assert.equal(hug(NAMES.en), undefined);
	assert.equal(hug([10, 10, 10, 10, 10]), undefined);
	assert.equal(hug([]), undefined);
});

test('the buttons fill the bar from 4 in to 4 from its end, however long the names', () => {
	for (const width of [320, 348, 360, 398, 416]) {
		for (const names of [NAMES.en, NAMES.fr, NAMES.ru, LONG, SHORT, [90, 90, 90, 90]]) {
			const buttons = arrange(width, names);
			const last = buttons.at(-1)!;
			assert.ok(Math.abs(buttons[0].x - 4) < 1e-9);
			assert.ok(Math.abs(last.x + last.width - (width - 4)) < 1e-9, `${width}: ${names.join(' ')}`);
			buttons.slice(1).forEach((button, index) => {
				const over = buttons[index].x + buttons[index].width - button.x;
				assert.ok(over < 20 + 1e-9, `${width}: ${over}`);
			});
		}
	}
});

test('one tab alone is the bar between its ends', () => {
	assert.deepEqual(arrange(360, [30]), [{ x: 4, width: 352 }]);
});

test('each tab has its part of the bar, and the parts meet', () => {
	const buttons = arrange(360, NAMES.ru);
	const all = parts(buttons);
	all.forEach((part, index) => {
		assert.ok(Math.abs(part.middle - (buttons[index].x + buttons[index].width / 2)) < 1e-9);
		if (index) assert.ok(Math.abs(part.from - all[index - 1].to) < 1e-9);
	});
	const equal = parts(arrange(360, NAMES.en));
	assert.ok(Math.abs(equal[0].from - 26 / 3) < 1e-9);
	assert.ok(Math.abs(equal[3].to - (360 - 26 / 3)) < 1e-9);
	assert.ok(Math.abs(equal[1].from - (26 / 3 + (360 - 52 / 3) / 4)) < 1e-9);
});
