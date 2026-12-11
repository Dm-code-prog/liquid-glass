/** The page's side of the glass: a canvas over the bar, and what only a page can give the engine. */
import { bands, paintBackdrop, type Context2D, type Made } from '../core/backdrop.ts';
import { rgb } from '../core/colour.ts';
import { watchNear } from '../core/near.ts';
import { watchPage } from '../core/watch.ts';
import { createEngine, type Counts, type Engine, type Inbound } from './engine.ts';
import { drawItems, drawLabel, measureNames, type Icon, type Item } from './items.ts';
import { arrange, type Button } from './layout.ts';
import { variantFor } from './look.ts';
import { BAR, BUTTON, LENS, LOOK, SENSE, type Variant } from './metrics.ts';
import type { FromWorker, ToWorker } from './worker.ts';

export type GlassOptions = {
	host: HTMLElement;
	tabs: readonly Item[];
	selected: number;
	scheme: Variant;
	tint: string;
	/** What lies under the bar, and the colour where the page is bare. */
	backdrop: () => readonly Element[];
	ground: () => string;
	onSelect: (index: number) => void;
	onReselect: (index: number) => void;
	onLayout: (buttons: readonly Button[]) => void;
	worker: boolean;
	/** A button, not a bar: glass with no lens, and this on it in place of tabs. */
	button?: () => { label: string; icon?: Icon };
};

export type Glass = ReturnType<typeof createGlass>;

/** How far the canvas reaches past the bar (points): the lens and the shadow need room. */
export const REACH = { side: 32, above: 24, below: 34 } as const;
/** The page's copy has this many pixels to a point: it is seen through frosted glass. */
const COPY = 2;
/**
 * A page that scrolls is copied this far (points) past the stage, ahead of the scroll and
 * behind it: until it has gone further the copy is moved, and no new one made.
 */
const SPARE = { ahead: 240, behind: 60 };
/** The elements this near (points) what is copied are kept track of: only they are gone through. */
const NEAR = 400;
/** A page that has stopped scrolling this long (milliseconds) is copied afresh, as it lies. */
const SETTLE = 160;
/** After a tall copy made for nothing, this many are made no taller than the stage. */
const PATIENCE = 8;
/** A click this soon (milliseconds) after a finger left the bar is that finger's own. */
const ECHO = 700;
/** Graphics taken away by the browser are asked for again this many times running. */
const RESTARTS = 5;
/** After this long (milliseconds) without losing them, the count starts again. */
const STEADY = 60_000;
/** The page's frames are timed again, to choose the engine's beat, no sooner than this (milliseconds). */
const PROBE = 4000;
const NOTHING: Counts = { frames: 0, spent: 0, worst: 0 };

export function createGlass(options: GlassOptions) {
	const { host } = options;
	let tabs = options.tabs;
	let scheme = options.scheme;
	let tint = options.tint;
	let place = options.selected;
	let destroyed = false;
	let restarts = 0;
	let restarted = -Infinity;

	let canvas: HTMLCanvasElement | null = null;
	let worker: Worker | null = null;
	let engine: Engine | null = null;
	let send: (message: Inbound, transfer?: Transferable[]) => void = () => {};
	let moving = false;
	/** Whether the engine keeps a 120 Hz beat of its own; null: on an iPhone only. */
	let beat: boolean | null = null;
	/** That beat (Hz), and when the page's own frames were last timed to choose it. */
	let hz = 120;
	let probed = -Infinity;
	let box = { left: 0, top: 0, width: 0, height: 0 };
	let density = 1;
	let buttons: Button[] = [];

	const copy =
		typeof OffscreenCanvas === 'undefined'
			? document.createElement('canvas')
			: new OffscreenCanvas(1, 1);
	const copyCtx = copy.getContext('2d', { willReadFrequently: true }) as Context2D;

	const counted: ((counts: Counts) => void)[] = [];

	const on = () => host.dataset.liquidGlass === 'on';
	function plain() {
		halt();
		canvas?.remove();
		canvas = null;
		host.dataset.liquidGlass = 'off';
		counted.splice(0).forEach((tell) => tell(NOTHING));
		page.stop();
		near.stop();
		sized.disconnect();
	}

	function halt() {
		worker?.terminate();
		worker = null;
		engine?.end();
		engine = null;
		send = () => {};
	}

	function hear(message: FromWorker) {
		if (destroyed) return;
		if (message.type === 'select') {
			place = message.index;
			options.onSelect(message.index);
		} else if (message.type === 'reselect') options.onReselect(message.index);
		else if (message.type === 'moving') {
			moving = message.moving;
			if (moving) probe();
		} else if (message.type === 'lost') restart();
		else if (message.type === 'counts') {
			const counts = { frames: message.frames, spent: message.spent, worst: message.worst };
			counted.splice(0).forEach((tell) => tell(counts));
		} else if (message.type === 'ready' && !message.drawing) {
			// The worker cannot draw here: the page does it.
			start(false);
		}
	}

	/** A new canvas: one handed to a worker, or one that has lost its graphics, cannot be used again. */
	function makeCanvas() {
		canvas?.remove();
		const made = document.createElement('canvas');
		made.setAttribute('aria-hidden', 'true');
		Object.assign(made.style, {
			// Set on the canvas, which shows no colour of its own, to be read back as the page resolves it.
			color: tint,
			position: 'absolute',
			left: `${-REACH.side}px`,
			top: `${-REACH.above}px`,
			width: `calc(100% + ${2 * REACH.side}px)`,
			height: `calc(100% + ${REACH.above + REACH.below}px)`,
			pointerEvents: 'none',
			visibility: tabs.length ? '' : 'hidden'
		});
		host.prepend(made);
		return (canvas = made);
	}

	let shownTint = '';
	function look() {
		shownTint = canvas ? getComputedStyle(canvas).color : '';
		send({ type: 'look', scheme, tint: rgb(shownTint) });
	}
	/** A tint given as `var(--accent)` is another colour when the page says so. */
	function tinted() {
		if (canvas && getComputedStyle(canvas).color !== shownTint) look();
	}

	// An iPhone (an iPad too) gives a page's script 60 frames a second
	// whatever the screen: there the engine keeps its own 120 Hz beat.
	const timed = () =>
		(beat ?? (typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none'))) &&
		worker !== null;
	function pace() {
		send({ type: 'pace', timer: timed(), hz });
	}

	/**
	 * In Low Power Mode an iPhone shows 60 frames a second and gives its pages 30: the engine
	 * then keeps a 60 Hz beat. Looked at as the bar starts to move, over a few of the page's
	 * frames. A busy page's frames are late too, but not evenly a thirtieth of a second apart.
	 */
	function probe() {
		const time = performance.now();
		if (!timed() || time - probed < PROBE) return;
		probed = time;
		let gaps: number[] = [];
		let last = 0;
		let tries = 0;
		const look = (now: number) => {
			if (destroyed) return;
			if (last) gaps.push(now - last);
			last = now;
			if (gaps.length < 6) return void requestAnimationFrame(look);
			const halved = gaps.filter((gap) => gap > 30 && gap < 37).length >= 5;
			const whole = gaps.filter((gap) => gap < 25).length >= 5;
			// Neither: the page was busy. Looked at again, a few times.
			if (!halved && !whole) {
				gaps = [];
				if (++tries < 4) requestAnimationFrame(look);
				else probed = -Infinity;
				return;
			}
			if (hz !== (halved ? 60 : 120)) {
				hz = halved ? 60 : 120;
				pace();
			}
		};
		requestAnimationFrame(look);
	}

	function hire(made: HTMLCanvasElement) {
		if (
			typeof Worker === 'undefined' ||
			typeof OffscreenCanvas === 'undefined' ||
			!('transferControlToOffscreen' in made)
		) {
			return null;
		}
		try {
			return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
		} catch {
			// A script served from another site may not be started as a worker: the page draws.
			return null;
		}
	}

	function start(inWorker: boolean) {
		halt();
		const made = makeCanvas();
		const thread = inWorker && options.worker ? hire(made) : null;
		if (thread) {
			const post = (message: ToWorker, transfer: Transferable[] = []) =>
				thread.postMessage(message, transfer);
			worker = thread;
			// A worker let go may still have something to say: it is not heard.
			thread.onmessage = (event: MessageEvent<FromWorker>) => {
				if (worker === thread) hear(event.data);
			};
			thread.onerror = () => {
				if (worker === thread) start(false);
			};
			const offscreen = made.transferControlToOffscreen();
			post({ type: 'canvas', canvas: offscreen }, [offscreen]);
			send = post;
		} else {
			const here = createEngine(made, (message) => {
				if (engine === here) hear(message);
			});
			if (!here.drawing) return plain();
			engine = here;
			send = (message) => here.receive(message);
		}
		host.dataset.liquidGlass = 'on';
		tone = null;
		pace();
		send({ type: 'calm', calm: calm.matches });
		look();
		box = { left: 0, top: 0, width: 0, height: 0 };
		measure();
		send({ type: 'follow', position: place, animate: false });
		repaint();
	}

	function restart() {
		if (destroyed) return;
		const time = performance.now();
		if (time - restarted > STEADY) restarts = 0;
		restarted = time;
		if (restarts++ >= RESTARTS) return plain();
		start(true);
	}

	function measure() {
		const rect = host.getBoundingClientRect();
		if (!rect.width) return;
		const dpr = Math.min(devicePixelRatio || 1, 3);
		const resized = rect.width !== box.width || rect.height !== box.height || dpr !== density;
		box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
		density = dpr;
		if (resized) stage();
	}

	function stage() {
		if (canvas) canvas.style.visibility = tabs.length ? '' : 'hidden';
		if (!box.width || !tabs.length) return;
		buttons = options.button
			? [{ x: 0, width: box.width }]
			: arrange(box.width, measureNames(tabs, density));
		send({
			type: 'stage',
			width: box.width + 2 * REACH.side,
			height: box.height + REACH.above + REACH.below,
			dpr: density,
			bar: [REACH.side, REACH.above, box.width, box.height],
			buttons,
			selected: Math.round(place),
			...(options.button ? { lens: false, swell: BUTTON.swell, blur: BUTTON.blur } : {})
		});
		options.onLayout(buttons);
		void items();
	}

	let drawn = 0;
	let inked = 0;
	async function items() {
		if (!box.width) return;
		const turn = ++drawn;
		// Three pictures: the bar at rest, a texel to a pixel; the same with every
		// name set as the selected tab's; and that finer, a tab enlarged under the
		// lifted lens, so its name is drawn at that size and not stretched to it.
		const scale = density;
		const larger = scale * LENS.magnify * (1 + BAR.swell / box.width);
		const made = [0, 1, 2].map(() => document.createElement('canvas'));
		const one = options.button?.();
		if (one) {
			await Promise.all(
				made.map((picture) => drawLabel(picture, one.label, one.icon, box.width, box.height, scale))
			);
		} else
			await Promise.all([
				drawItems(made[0], tabs, buttons, box.width, scale),
				drawItems(made[1], tabs, buttons, box.width, scale, true),
				drawItems(made[2], tabs, buttons, box.width, larger, true, scale)
			]);
		if (turn !== drawn || destroyed) return;
		if (worker) {
			const bitmaps = await Promise.all(made.map((picture) => createImageBitmap(picture)));
			if (turn !== drawn || destroyed) return bitmaps.forEach((bitmap) => bitmap.close());
			send({ type: 'items', pictures: bitmaps }, bitmaps);
		} else send({ type: 'items', pictures: made });
		inked = turn;
	}

	/** Where a document or an element has scrolled to; null for what does not scroll. */
	function where(target: EventTarget): [number, number] | null {
		const el = target instanceof Document ? target.scrollingElement : target;
		return el instanceof Element ? [el.scrollLeft, el.scrollTop] : null;
	}

	/** What has happened since the page was last looked at: anything at all, or only scrolling. */
	let whole = true;
	const scrolled = new Set<EventTarget>();
	let settled = false;
	/** What scrolled last, alone: where it was, which way it went (down: 1), and when. */
	let roller: EventTarget | null = null;
	let rolledTo: [number, number] = [0, 0];
	let heading = 0;
	let sideways = false;
	let rolled = -Infinity;
	/**
	 * How many copies to come are no taller than the stage: a tall one that could not be
	 * moved, or was not before the next was wanted, was made for nothing.
	 */
	let lean = 0;
	let patience = PATIENCE;
	let taken: {
		box: typeof box;
		above: number;
		below: number;
		/** What may scroll under it, where that was, and whether the copy moved is then the page. */
		target: EventTarget | null;
		at: [number, number];
		rigid: boolean;
		moved: boolean;
		/** How light it is, by rows, and the rows looked at. */
		band: (top: number, height: number) => number;
		sensed: [number, number];
	} | null = null;
	let settling: ReturnType<typeof setTimeout> | null = null;
	let copies = 0;
	let pruned = 0;
	let slides = 0;

	function settle() {
		if (settling !== null) clearTimeout(settling);
		settling = setTimeout(() => {
			settling = null;
			settled = true;
			queue();
		}, SETTLE);
	}

	function paint() {
		queued = 0;
		const all = whole;
		const one = scrolled.size === 1 ? [...scrolled][0] : null;
		const flat = settled && !all && !scrolled.size;
		if (scrolled.size > 1) roller = null;
		whole = settled = false;
		scrolled.clear();
		if (destroyed || !on()) return;
		measure();
		if (!box.width) return;

		// How far the page has gone since it was last looked at: what is near is known a frame late.
		let leapt = all || !flat;
		const at = one && where(one);
		if (one && at) {
			if (roller === one) {
				const dx = at[0] - rolledTo[0];
				const dy = at[1] - rolledTo[1];
				if (dy) heading = Math.sign(dy);
				sideways = dx !== 0;
				leapt = all || Math.abs(dx) > NEAR / 2 || Math.abs(dy) > NEAR / 2;
			} else sideways = false;
			roller = one;
			rolledTo = at;
			rolled = performance.now();
			if (!all && slid(one, at)) return;
		}
		take(leapt, flat);
	}

	/** Shows the copy the engine has, moved as the page has: true where that is the page. */
	function slid(target: EventTarget, at: [number, number]) {
		const had = taken;
		if (!had || had.target !== target || !had.rigid) return false;
		if (
			box.left !== had.box.left ||
			box.top !== had.box.top ||
			box.width !== had.box.width ||
			box.height !== had.box.height
		) {
			return false;
		}
		const by = at[1] - had.at[1];
		if (at[0] !== had.at[0] || by < -had.above || by > had.below) return false;
		const mean = had.band(had.sensed[0] + by * COPY, had.sensed[1]);
		toned(mean);
		send({ type: 'slide', by, mean });
		had.moved = true;
		patience = PATIENCE;
		slides++;
		settle();
		return true;
	}

	/** Every element gone through (`full`), or those near; no taller than the stage (`flat`). */
	function take(full: boolean, flat: boolean) {
		if (roller instanceof Element && !roller.isConnected) roller = null;
		const target = roller;
		const at = target && where(target);
		const rolling = !flat && at !== null && performance.now() - rolled < SETTLE;
		// Tall once a copy has shown that this scroll moves the page whole, and not across.
		if (taken && taken.above + taken.below > 0 && taken.rigid && !taken.moved) {
			// Twice as long each time: a page that changes as it scrolls is copied as it always was.
			lean = patience;
			patience = Math.min(64, patience * 2);
		}
		if (flat) lean = 0;
		const tall =
			rolling && !sideways && lean <= 0 && taken !== null && taken.target === target && taken.rigid;
		if (!tall && lean > 0) lean--;
		const middle = (SPARE.ahead + SPARE.behind) / 2;
		const above = !tall ? 0 : heading < 0 ? SPARE.ahead : heading > 0 ? SPARE.behind : middle;
		const below = !tall ? 0 : heading > 0 ? SPARE.ahead : heading < 0 ? SPARE.behind : middle;

		const width = box.width + 2 * REACH.side;
		const height = box.height + REACH.above + REACH.below;
		const w = Math.round(width * COPY);
		const h = Math.round((height + above + below) * COPY);
		if (copy.width !== w || copy.height !== h) {
			copy.width = w;
			copy.height = h;
		}
		const stage = new DOMRect(box.left - REACH.side, box.top - REACH.above, width, height);
		const area = new DOMRect(stage.left, stage.top - above, width, height + above + below);
		tinted();
		const roots = behind();
		// Asked for the tallest copy there may be, so that it holds for all of them.
		const known =
			rolling || flat
				? near.within({
						left: stage.left,
						top: stage.top - SPARE.ahead,
						right: stage.right,
						bottom: stage.bottom + SPARE.ahead
					})
				: null;
		const made: Made = { scroller: target instanceof Element ? target : null, rigid: true };
		const only = full ? null : known;
		paintBackdrop(copyCtx, area, roots, COPY, host, options.ground(), only, made);
		copyCtx.setTransform(1, 0, 0, 1, 0, 0);
		copies++;
		if (only) pruned++;

		// How light the page is under the bar and a little round it, no further than the screen.
		const reach = Math.min(SENSE.reach, REACH.side, REACH.above, REACH.below);
		const left = Math.max(0, box.left - reach);
		const top = Math.max(0, box.top - reach);
		const right = Math.min(innerWidth, box.left + box.width + reach);
		const bottom = Math.min(innerHeight, box.top + box.height + reach);
		const band = bands(
			copyCtx,
			Math.round((left - area.left) * COPY),
			Math.round((right - left) * COPY)
		);
		const sensed: [number, number] = [(top - area.top) * COPY, (bottom - top) * COPY];
		const mean = band(...sensed);

		const rigid = target !== null && made.rigid;
		taken = {
			box: { ...box },
			above,
			below,
			target,
			at: at ?? [0, 0],
			rigid,
			moved: false,
			band,
			sensed
		};
		// Not again until the page has come to rest.
		if (tall && !rigid) lean = Infinity;
		toned(mean);

		const spare = tall ? { above, below } : {};
		if (worker && 'transferToImageBitmap' in copy) {
			const bitmap = copy.transferToImageBitmap();
			send({ type: 'page', picture: bitmap, mean, ...spare }, [bitmap]);
		} else send({ type: 'page', picture: copy, mean, ...spare });
		if (tall) settle();
		else if (settling !== null) {
			clearTimeout(settling);
			settling = null;
		}
	}

	/** The glass turns as the engine's does (`look.ts`); the focus ring is the colour of the names. */
	function toned(mean: number) {
		const now = variantFor(scheme, mean, tone ?? scheme);
		if (now !== tone) {
			tone = now;
			host.style.setProperty('--liquid-glass-ink', `rgb(${LOOK[now].ink.join(' ')})`);
		}
	}

	/** Which glass shows; null until the page has been looked at. */
	let tone: Variant | null = null;
	let watched: readonly Element[] = [];
	/** `backdrop` may answer other elements each time: the watch follows them. */
	function behind() {
		const now = options.backdrop();
		if (now.length !== watched.length || now.some((root, index) => root !== watched[index])) {
			watched = [...now];
			page.observe(now);
			near.observe(now);
		}
		return now;
	}

	let queued = 0;
	function queue() {
		if (!queued && !destroyed) queued = requestAnimationFrame(paint);
	}
	function repaint() {
		whole = true;
		queue();
	}
	/** After a scroll and nothing else, what scrolled is told: the copy may only have to be moved. */
	function changed(scrolledIn?: EventTarget) {
		if (scrolledIn) scrolled.add(scrolledIn);
		else whole = true;
		queue();
	}

	// Positions are along the bar, from its left edge. The plain bar has no lens: its links are tapped.
	let finger: number | null = null;
	let lifted = -Infinity;
	const along = (event: PointerEvent) => event.clientX - box.left;
	function down(event: PointerEvent) {
		if (!on() || !tabs.length || finger !== null || !event.isPrimary || event.button > 0) return;
		// A click that asks for a new tab or window, or for the browser's menu, is the link's own.
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		if (options.button && host.matches(':disabled')) return;
		finger = event.pointerId;
		measure();
		// A button's click is the browser's own: a pointer let go beside it must not be one.
		if (options.button) host.addEventListener('pointerleave', cancel, { once: true });
		else {
			try {
				host.setPointerCapture(event.pointerId);
			} catch {
				// A pointer that cannot be captured is followed while it is over the bar.
				host.addEventListener('pointerleave', cancel, { once: true });
			}
		}
		send({ type: 'down', at: along(event) });
	}
	function move(event: PointerEvent) {
		if (event.pointerId === finger) send({ type: 'move', at: along(event) });
	}
	function up(event: PointerEvent) {
		if (event.pointerId !== finger) return;
		finger = null;
		lifted = performance.now();
		if (options.button) {
			const rect = host.getBoundingClientRect();
			const beside =
				event.clientX < rect.left ||
				event.clientX > rect.right ||
				event.clientY < rect.top ||
				event.clientY > rect.bottom;
			if (beside) return send({ type: 'cancel' });
		}
		send({ type: 'up', at: along(event) });
	}
	function cancel(event: PointerEvent) {
		if (event.pointerId !== finger) return;
		finger = null;
		send({ type: 'cancel' });
	}
	// Left to the phone, a long press on an iPhone drags the link off as a
	// picture, or holds its magnifying glass over it. The plain bar answers no
	// touch, and leaves its links to be tapped.
	function touch(event: TouchEvent) {
		if (on() && !options.button && event.cancelable) event.preventDefault();
	}
	const still = (event: Event) => event.preventDefault();

	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	const calmed = () => send({ type: 'calm', calm: calm.matches });
	const shown = () => {
		// A phone may take the graphics from a page in the background: drawing again finds that out.
		if (document.visibilityState !== 'visible') return;
		look();
		repaint();
	};
	const page = watchPage(changed, host);
	const near = watchNear(host, NEAR);
	const sized = new ResizeObserver(repaint);

	host.addEventListener('pointerdown', down);
	host.addEventListener('pointermove', move);
	host.addEventListener('pointerup', up);
	host.addEventListener('pointercancel', cancel);
	host.addEventListener('lostpointercapture', cancel);
	host.addEventListener('touchstart', touch, { passive: false });
	host.addEventListener('dragstart', still);
	document.addEventListener('visibilitychange', shown);
	calm.addEventListener('change', calmed);
	sized.observe(host);
	start(true);

	return {
		follow(position: number, animate: boolean) {
			place = position;
			send({ type: 'follow', position, animate });
		},
		setTabs(next: readonly Item[]) {
			tabs = next;
			stage();
			repaint();
		},
		watch() {
			const before = watched;
			behind();
			if (watched !== before) repaint();
		},
		setLook(nextScheme: Variant, nextTint: string) {
			scheme = nextScheme;
			tint = nextTint;
			if (canvas) canvas.style.color = tint;
			look();
			repaint();
		},
		repaint,
		/** Pressed and let go with no pointer: the keyboard's click. */
		tap() {
			if (!on() || finger !== null) return;
			measure();
			send({ type: 'down', at: box.width / 2 });
			setTimeout(() => {
				if (finger === null) send({ type: 'up' });
			}, 90);
		},
		/** Whether a finger on the bar has dealt with the click that follows it. */
		get handled() {
			return finger !== null || performance.now() - lifted < ECHO;
		},
		get mode() {
			return !on() ? 'plain' : worker ? 'worker' : 'page';
		},
		// What follows is for the tests and the benchmarks.
		get engine() {
			return engine;
		},
		get moving() {
			return moving;
		},
		get copied() {
			return { copies, pruned, slides };
		},
		/** Whether the tabs as they are now have been given to the engine to draw. */
		get inked() {
			return drawn > 0 && inked === drawn;
		},
		counts() {
			if (!on()) return Promise.resolve(NOTHING);
			return new Promise<Counts>((tell) => {
				counted.push(tell);
				send({ type: 'count' });
			});
		},
		setBeat(timer: boolean) {
			beat = timer;
			pace();
		},
		destroy() {
			destroyed = true;
			cancelAnimationFrame(queued);
			if (settling !== null) clearTimeout(settling);
			page.stop();
			near.stop();
			sized.disconnect();
			host.removeEventListener('pointerdown', down);
			host.removeEventListener('pointermove', move);
			host.removeEventListener('pointerup', up);
			host.removeEventListener('pointercancel', cancel);
			host.removeEventListener('lostpointercapture', cancel);
			host.removeEventListener('touchstart', touch);
			host.removeEventListener('dragstart', still);
			document.removeEventListener('visibilitychange', shown);
			calm.removeEventListener('change', calmed);
			halt();
			canvas?.remove();
			delete host.dataset.liquidGlass;
			host.style.removeProperty('--liquid-glass-ink');
			if (!host.getAttribute('style')) host.removeAttribute('style');
		}
	};
}
