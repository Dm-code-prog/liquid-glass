/**
 * Says when a page of the tests can be looked at (`data-ready` on `<html>`, which `serve.mjs`
 * waits for): by what the bar has done, not by the clock, which a busy machine does not keep.
 */
import type { Glass } from '../src/tab-bar/glass.ts';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Two seconds of looks. */
const LONGEST = 40;
const mark = () => document.documentElement.setAttribute('data-ready', '');

/** The bar's tabs are drawn and nothing moves: its pixels can be read. */
export async function drawn(glass: Glass) {
	while (glass.mode !== 'plain' && !glass.inked) await wait(20);
	// No frame in two looks running: the tabs are drawn. A bar that never stops
	// drawing (a finger held on it) is not waited for longer than `LONGEST` looks.
	for (let still = 0, looks = 0; still < 2 && looks < LONGEST; looks++) {
		await wait(50);
		const { frames } = await glass.counts();
		still = frames ? 0 : still + 1;
	}
	mark();
}

/**
 * A bar is on the page and its tabs are laid out: it can be touched. `pause` (milliseconds)
 * is left for the first frame, on a page that cannot reach the bar's glass.
 */
export async function laid(pause = 0) {
	const there = () => {
		const bar = document.querySelector<HTMLElement>('.liquid-glass-tab-bar');
		const tab = bar?.querySelector<HTMLElement>('.liquid-glass-tab');
		return (
			bar?.dataset.liquidGlass === 'off' ||
			!!tab?.style.getPropertyValue('--liquid-glass-tab-width')
		);
	};
	while (!there()) await wait(20);
	await wait(pause);
	mark();
}

/** A button is on the page and its glass is on, or cannot be: it can be pressed. */
export async function placed() {
	while (!document.querySelector('.liquid-glass-button[data-liquid-glass]')) await wait(20);
	mark();
}
