import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resting, step, type Moving } from '../src/core/spring.ts';

const run = (spring: { response: number; damping: number }, dt: number, seconds: number) => {
	const state: Moving = { value: 0, velocity: 0 };
	let most = 0;
	for (let t = 0; t < seconds - 1e-9; t += dt) {
		step(state, 1, spring, dt);
		most = Math.max(most, state.value);
	}
	return { state, most };
};

test('a spring is the same at 60 frames a second, at 120 and in one step', () => {
	for (const spring of [
		{ response: 0.33, damping: 0.9 },
		{ response: 0.29, damping: 0.63 },
		{ response: 0.15, damping: 1 }
	]) {
		const whole: Moving = { value: 0, velocity: 0 };
		step(whole, 1, spring, 0.2);
		for (const hz of [60, 120, 240]) {
			const { state } = run(spring, 1 / hz, 0.2);
			assert.ok(Math.abs(state.value - whole.value) < 1e-9, `${hz} Hz value`);
			assert.ok(Math.abs(state.velocity - whole.velocity) < 1e-7, `${hz} Hz velocity`);
		}
	}
});

test('a critically damped spring never passes its target', () => {
	const { most, state } = run({ response: 0.3, damping: 1 }, 1 / 120, 2);
	assert.ok(most <= 1);
	assert.ok(resting(state, 1, 1e-4));
});

test('an underdamped spring overshoots by what its damping says', () => {
	const damping = 0.63;
	const { most } = run({ response: 0.29, damping }, 1 / 960, 2);
	const expected = Math.exp((-damping * Math.PI) / Math.sqrt(1 - damping * damping));
	assert.ok(Math.abs(most - 1 - expected) < 2e-3, `${most - 1} against ${expected}`);
});

test('a spring at rest stays at rest, and a step of no time changes nothing', () => {
	const state: Moving = { value: 3, velocity: 0 };
	step(state, 3, { response: 0.3, damping: 0.5 }, 1);
	assert.deepEqual(state, { value: 3, velocity: 0 });
	const moving: Moving = { value: 0, velocity: 5 };
	step(moving, 1, { response: 0.3, damping: 0.5 }, 0);
	assert.deepEqual(moving, { value: 0, velocity: 5 });
});
