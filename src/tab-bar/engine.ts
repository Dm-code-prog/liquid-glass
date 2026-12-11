/** The tab bar's engine: motion, look and drawing, driven by messages, in a worker or on the page. */
import type { Rgb } from '../core/colour.ts';
import type { Picture } from '../core/gl.ts';
import { resting, step, type Moving } from '../core/spring.ts';
import { parts, type Button } from './layout.ts';
import { lookFor, variantFor } from './look.ts';
import { OPTICS, SPRINGS, type Variant } from './metrics.ts';
import { createMotion, type Frame, type Motion } from './motion.ts';
import { createRenderer, TABS_MOST, type Box, type Renderer, type Scene } from './renderer.ts';

export type Stage = {
	/** Sizes in points; `dpr` is pixels per point. */
	width: number;
	height: number;
	dpr: number;
	bar: Box;
	buttons: Button[];
	selected: number;
	/** A button: glass with no lens on it, and its own swell under a finger. */
	lens?: boolean;
	swell?: number;
	blur?: number;
};

export type Inbound =
	| ({ type: 'stage' } & Stage)
	/** Three pictures: the tabs as they are on the bar, as the selected one is, and that enlarged. */
	| { type: 'items'; pictures: Picture[] }
	/** The page under the stage, and `above` and `below` (points) more of it. */
	| { type: 'page'; picture: Picture; mean: number; above?: number; below?: number }
	/** The page has scrolled `by` points since that picture: it is shown that much lower. */
	| { type: 'slide'; by: number; mean: number }
	| { type: 'look'; scheme: Variant; tint: Rgb }
	| { type: 'calm'; calm: boolean }
	/** Keep a beat of the engine's own (120 Hz, or `hz`), not the screen's frames. */
	| { type: 'pace'; timer: boolean; hz?: number }
	/** In points along the bar. */
	| { type: 'down' | 'move'; at: number }
	| { type: 'up'; at?: number }
	| { type: 'cancel' }
	/** In tabs: 1.5 is half way from the second to the third. */
	| { type: 'follow'; position: number; animate: boolean }
	/** Asks for `counts`, and starts them again from nothing. */
	| { type: 'count' };

export type Outbound =
	| { type: 'select'; index: number }
	| { type: 'reselect'; index: number }
	| { type: 'moving'; moving: boolean }
	/** The browser has taken the graphics away: the bar must be made again. */
	| { type: 'lost' }
	| ({ type: 'counts' } & Counts);

/** Frames drawn, the milliseconds spent drawing them, and the longest wait between two. */
export type Counts = { frames: number; spent: number; worst: number };

export type Engine = ReturnType<typeof createEngine>;

/** Apple lays the resting capsule out on whole pixels: its left edge leaves the grid as it lifts. */
function rested(frame: Frame, origin: number, dpr: number) {
	const left = origin + frame.x - frame.halfWidth;
	const snapped = Math.round(left * dpr) / dpr;
	const loose = Math.min(1, frame.lift * 4);
	return frame.x + (snapped - left) * (1 - loose);
}

export function createEngine(
	canvas: HTMLCanvasElement | OffscreenCanvas,
	post: (message: Outbound) => void
) {
	let renderer: Renderer | null = null;
	try {
		renderer = createRenderer(canvas);
	} catch {
		// The bar cannot be drawn here: the page shows a plain one.
	}
	let stage: Stage | null = null;
	let motion: Motion | null = null;
	/** Each tab's middle and the ends of its part of the bar, as the shader takes them. */
	const tabs = new Float32Array(3 * TABS_MOST);

	let scheme: Variant = 'dark';
	let variant: Variant = 'dark';
	let tint: Rgb = [0, 0, 0];
	/** How light the page under the bar is (0..255), eased. */
	let wanted = 0;
	const mean: Moving = { value: 0, velocity: 0 };
	const light: Moving = { value: 0, velocity: 0 };
	let seen = false;

	let calm = false;
	let timer = false;
	/** A frame of the engine's own beat (milliseconds). */
	let pulse = 1000 / 120;
	let running = false;
	let last = 0;
	let due = 0;
	let dirty = false;
	let ticked = false;
	const counts: Counts = { frames: 0, spent: 0, worst: 0 };
	/** The engine's own clock is off: time passes only by `advance`. */
	let stopped = false;
	let ended = false;

	const now = () => performance.now();

	function scene(frame: Frame): Scene {
		const { bar, buttons } = stage!;
		const lens = stage!.lens !== false;
		const look = lookFor(scheme, mean.value, Math.min(1, Math.max(0, light.value)));
		return {
			bar,
			count: Math.min(buttons.length, TABS_MOST),
			scale: frame.scale,
			shift: frame.lean,
			lens: lens
				? [
						bar[0] + rested(frame, bar[0], stage!.dpr),
						bar[1] + bar[3] / 2,
						frame.halfWidth,
						frame.halfHeight
					]
				: [-1e4, -1e4, 1, 1],
			lift: lens ? frame.glass : 0,
			rim: lens ? frame.rim : 0,
			fill: lens ? frame.fill : 0,
			glow: [bar[0] + frame.glowAt, frame.glow, frame.wide],
			press: frame.press,
			look: lens ? look : { ...look, inkAlpha: 1 },
			tint,
			page: [0, 0, stage!.width, stage!.height],
			tabs
		};
	}

	function lost() {
		if (ended) return;
		ended = true;
		post({ type: 'lost' });
	}
	canvas.addEventListener('webglcontextlost', lost);

	function draw() {
		// Not before the page behind has been seen: glass over nothing is a black bar.
		if (ended || !renderer || !stage || !motion || !seen) return;
		if (renderer.lost) return lost();
		const before = now();
		renderer.draw(scene(motion.frame()));
		counts.frames++;
		counts.spent += now() - before;
		dirty = false;
	}

	const settled = () =>
		resting(mean, wanted, 0.5) && resting(light, variant === 'light' ? 1 : 0, 0.002);

	function advance(seconds: number) {
		if (!motion) return false;
		if (calm) motion.settle();
		else motion.advance(seconds);
		variant = variantFor(scheme, wanted, variant);
		step(mean, wanted, SPRINGS.flip, calm ? 10 : seconds);
		step(light, variant === 'light' ? 1 : 0, SPRINGS.flip, calm ? 10 : seconds);
		return !(motion.still && settled());
	}

	function tick() {
		if (stopped || ended) {
			running = false;
			return;
		}
		const time = now();
		if (ticked) counts.worst = Math.max(counts.worst, time - last);
		ticked = true;
		const moving = advance((time - last) / 1000);
		last = time;
		draw();
		if (moving) schedule();
		else {
			running = false;
			post({ type: 'moving', moving: false });
		}
	}

	function schedule() {
		if (timer || typeof requestAnimationFrame === 'undefined') {
			// Kept to the beat, so a late frame does not make the next one late.
			due = Math.max(due + pulse, now());
			setTimeout(tick, due - now());
		} else requestAnimationFrame(tick);
	}

	function wake() {
		if (stopped || ended || running || !motion || !renderer) return;
		running = true;
		ticked = false;
		last = due = now();
		post({ type: 'moving', moving: true });
		schedule();
	}

	function receive(message: Inbound) {
		if (ended) return;
		switch (message.type) {
			case 'count':
				post({ type: 'counts', ...counts });
				counts.frames = counts.spent = counts.worst = 0;
				return;
			case 'stage': {
				stage = message;
				renderer?.resize(message.width, message.height, message.dpr);
				renderer?.setBlur(message.blur ?? OPTICS.blur);
				const layout = { width: message.bar[2], buttons: message.buttons, swell: message.swell };
				parts(message.buttons)
					.slice(0, TABS_MOST)
					.forEach((part, index) => tabs.set([part.middle, part.from, part.to], 3 * index));
				if (motion) motion.resize(layout);
				else
					motion = createMotion(
						layout,
						message.selected,
						(index) => post({ type: 'select', index }),
						(index) => post({ type: 'reselect', index })
					);
				dirty = true;
				break;
			}
			case 'items':
				renderer?.setItems(message.pictures);
				for (const picture of message.pictures) if ('close' in picture) picture.close();
				dirty = true;
				break;
			case 'page':
				if (stage) {
					renderer?.setPage(
						message.picture,
						stage.width,
						stage.height,
						message.above,
						message.below
					);
					wanted = message.mean;
					if (!seen) {
						// The first look at the page: the glass is at once what it should be.
						seen = true;
						mean.value = wanted;
						variant = variantFor(scheme, wanted, scheme);
						mean.velocity = 0;
						light.value = variant === 'light' ? 1 : 0;
					}
					dirty = true;
				}
				if ('close' in message.picture) message.picture.close();
				break;
			case 'slide':
				if (!seen) break;
				renderer?.slide(message.by);
				wanted = message.mean;
				dirty = true;
				break;
			case 'look':
				scheme = message.scheme;
				tint = message.tint;
				if (!seen) {
					variant = scheme;
					light.value = variant === 'light' ? 1 : 0;
				}
				dirty = true;
				break;
			case 'calm':
				calm = message.calm;
				break;
			case 'pace':
				timer = message.timer;
				pulse = 1000 / (message.hz ?? 120);
				break;
			case 'down':
				motion?.down(message.at);
				break;
			case 'move':
				motion?.move(message.at);
				break;
			case 'up':
				motion?.up(message.at);
				break;
			case 'cancel':
				motion?.cancel();
				break;
			case 'follow':
				motion?.follow(message.position, message.animate && !calm);
				dirty = true;
				break;
		}
		if (!motion) return;
		const moving = !(motion.still && settled()) || message.type === 'down';
		if (moving || !motion.still) wake();
		else if (dirty && !running) {
			advance(0);
			draw();
		}
	}

	return {
		receive,
		get drawing() {
			return renderer !== null;
		},
		end() {
			ended = true;
			canvas.removeEventListener('webglcontextlost', lost);
			renderer?.release();
		},
		// The rest is for the tests and the benchmarks, which step the clock by hand.
		advance,
		draw,
		stop() {
			stopped = true;
		},
		frame: () => motion?.frame() ?? null,
		finish: () => renderer?.finish()
	};
}
