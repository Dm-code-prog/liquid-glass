/**
 * Plays a recorded gesture through the bar's motion (`motion.ts`) and reads
 * it at the moments Apple's bar was measured (`reference/motion.json`), in
 * the same terms: the lens's middle, width and height in the bar's own
 * points, the bar's scale and lean.
 */
import { arrange } from '../src/tab-bar/layout.ts';
import { createMotion, type Layout } from '../src/tab-bar/motion.ts';

export type Touch = { t: number; type: 'down' | 'move' | 'up'; at?: number };
export type Sample = {
	t: number;
	scale?: number;
	x?: number;
	w?: number;
	h?: number;
	lean?: number;
	/** Whether the lens's rim is lit: it is glass, not a flat capsule. */
	lit?: number;
};
export type Gesture = {
	name: string;
	about: string;
	selected: number;
	/** The language of the tabs' names, when not English. */
	names?: keyof typeof NAMES;
	touches: Touch[];
	samples: Sample[];
};

/**
 * How wide UIKit sets the four tabs' names (its labels' frames, in the
 * plain face), in the app's three languages.
 */
export const NAMES = {
	en: [44, 53 + 2 / 3, 28, 41 + 1 / 3],
	fr: [50, 72 + 1 / 3, 45, 45 + 1 / 3],
	ru: [43 + 1 / 3, 79, 26 + 1 / 3, 56]
};

/** Apple's bar on the iPhone the recordings were made on: 360 points wide, four tabs. */
export const layoutOf = (names: keyof typeof NAMES = 'en'): Layout => ({
	width: 360,
	buttons: arrange(360, NAMES[names])
});
export const LAYOUT = layoutOf();

export function play(gesture: Gesture, hz = 240) {
	const picked: number[] = [];
	const motion = createMotion(layoutOf(gesture.names), gesture.selected, (index) =>
		picked.push(index)
	);
	const touches = [...gesture.touches].sort((a, b) => a.t - b.t);
	const times = gesture.samples.map((sample) => sample.t);
	let now = Math.min(touches[0].t, times[0]);
	let next = 0;
	const frames = times.map((time) => {
		while (now < time - 1e-9) {
			while (next < touches.length && touches[next].t <= now + 1e-9) {
				const touch = touches[next++];
				if (touch.type === 'down') motion.down(touch.at!);
				else if (touch.type === 'move') motion.move(touch.at!);
				else motion.up(touch.at);
			}
			const until = Math.min(time, next < touches.length ? touches[next].t : Infinity);
			const dt = Math.max(1e-6, Math.min(1 / hz, until - now));
			motion.advance(dt);
			now += dt;
		}
		const frame = motion.frame();
		return {
			t: time,
			scale: frame.scale,
			lean: frame.lean,
			x: frame.x,
			w: frame.halfWidth * 2,
			h: frame.halfHeight * 2,
			/** The lens's own width, with no lift or jelly in it. */
			wide: frame.wide,
			lift: frame.lift,
			glass: frame.glass,
			rim: frame.rim,
			fill: frame.fill,
			glow: frame.glow,
			glowAt: frame.glowAt
		};
	});
	return { frames, picked, motion };
}
