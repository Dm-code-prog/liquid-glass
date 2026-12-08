import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLIP, TONE } from '../src/tab-bar/metrics.ts';
import { lookFor, tone, variantFor } from '../src/tab-bar/look.ts';

test('the glass over a flat grey is the grey Apple’s glass is, within 2 of 255', () => {
	// Measured on Apple's bar, dark glass: the page's grey and the glass's over it.
	for (const [page, glass] of [
		[0, 19],
		[128, 87.6],
		[255, 110]
	]) {
		const { add, gain } = tone('dark', page);
		assert.ok(Math.abs(add + gain * page - glass) < 2.5, `${page}: ${add + gain * page}`);
	}
});

test('the tone runs smoothly between its measurements', () => {
	for (const variant of ['dark', 'light'] as const) {
		const rows = TONE[variant];
		for (let mean = rows[0][0]; mean < 255; mean++) {
			const a = tone(variant, mean);
			const b = tone(variant, mean + 1);
			assert.ok(
				Math.abs(a.add + a.gain * mean - (b.add + b.gain * (mean + 1))) < 1.5,
				`${variant} ${mean}`
			);
		}
	}
});

test('the glass turns only past its thresholds and keeps what it is between them', () => {
	for (const scheme of ['dark', 'light'] as const) {
		const { toLight, toDark } = FLIP[scheme];
		assert.ok(toDark < toLight);
		const between = (toLight + toDark) / 2;
		assert.equal(variantFor(scheme, between, 'dark'), 'dark');
		assert.equal(variantFor(scheme, between, 'light'), 'light');
		assert.equal(variantFor(scheme, toLight + 1, 'dark'), 'light');
		assert.equal(variantFor(scheme, toDark - 1, 'light'), 'dark');
	}
});

test('a look half way between the glasses is between them', () => {
	const dark = lookFor('dark', 120, 0);
	const light = lookFor('dark', 120, 1);
	const half = lookFor('dark', 120, 0.5);
	for (const key of ['add', 'gain', 'chroma'] as const) {
		assert.ok(half[key] >= Math.min(dark[key], light[key]) - 1e-9);
		assert.ok(half[key] <= Math.max(dark[key], light[key]) + 1e-9);
	}
	assert.ok(light.add > dark.add, 'light glass adds more light');
});

test('the names not selected reach AA (4.5:1) on every glass over every page', () => {
	const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	const ratio = (a: number, b: number) => {
		const [high, low] = [linear(a), linear(b)].sort((x, y) => y - x);
		return (high + 0.05) / (low + 0.05);
	};
	for (const scheme of ['dark', 'light'] as const) {
		for (const glass of ['dark', 'light'] as const) {
			for (let mean = 0; mean <= 255; mean++) {
				// Only the glass that is shown over such a page.
				if (variantFor(scheme, mean, glass) !== glass) continue;
				const look = lookFor(scheme, mean, glass === 'light' ? 1 : 0);
				const under = Math.min(1, look.add + (look.gain * mean) / 255);
				const name = under + look.inkAlpha * (look.ink[0] - under);
				assert.ok(
					ratio(name, under) >= 4.5,
					`${scheme}, ${glass} glass, page ${mean}: ${ratio(name, under)}`
				);
			}
		}
	}
});
