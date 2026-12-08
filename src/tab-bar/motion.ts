/**
 * How the tab bar moves: the lens after the finger, the bar swelling under
 * it, the jelly of the lens's shape, the landing on a tab.
 *
 * It is a simulation with no screen in it: touches go in (`down`, `move`,
 * `up`, `cancel`), time goes in (`advance`), and what to draw comes out
 * (`frame`). So it runs the same in a worker, on the page and in a test.
 *
 * All positions are points along the bar, from its left edge at rest.
 */
import { resting, step, type Moving } from '../core/spring.ts';
import type { Button } from './layout.ts';
import { BAR, JELLY, LENS, LINGER, SPRINGS } from './metrics.ts';

/** The bar's width and its tabs' buttons (`layout.ts`). */
export type Layout = { width: number; buttons: readonly Button[] };

export type Frame = {
	/** The bar's scale about its middle, and how far it leans. */
	scale: number;
	lean: number;
	/** How pressed the bar is: 0 at rest, 1 under a finger. */
	press: number;
	/** The lens: its middle, its half sizes, how lifted (0 a flat capsule, 1 glass). */
	x: number;
	halfWidth: number;
	halfHeight: number;
	/** How wide it would rest where it is: its tab's button. */
	wide: number;
	lift: number;
	/** How much the selection bends light: 0 a flat capsule, 1 a lens. It is glass sooner than it is large. */
	glass: number;
	/** The lens's lit rim, 0 to 1, and how filled the capsule under the selected tab is. */
	rim: number;
	fill: number;
	/** The light a finger puts in the glass: where its middle is, and how strong. */
	glowAt: number;
	glow: number;
};

export type Motion = ReturnType<typeof createMotion>;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function createMotion(
	layout: Layout,
	selected: number,
	/** A finger let go on another tab than the one chosen. */
	onSelect: (index: number) => void,
	/** A finger let go on the tab that is chosen already: an iOS tab bar takes its page back to the top. */
	onReselect: (index: number) => void = () => {}
) {
	let { width, buttons } = layout;
	const last = () => buttons.length - 1;
	const middle = (index: number) => buttons[index].x + buttons[index].width / 2;
	/** From one tab's middle to the next, taken over the whole bar. */
	const pitch = () => (last() > 0 ? (middle(last()) - middle(0)) / last() : width);
	/**
	 * Between two tabs (pages sliding, half way from one to the next):
	 * what lies that far from the one to the other, in tabs.
	 */
	const between = (position: number, of: (index: number) => number) => {
		if (last() < 1) return of(0);
		const index = clamp(Math.floor(position), 0, last() - 1);
		return of(index) + (of(index + 1) - of(index)) * (position - index);
	};
	const place = (position: number) => between(position, middle);
	const breadth = (position: number) => between(position, (index) => buttons[index].width);
	/** The place in tabs of a point along the bar. */
	const position = (x: number) => {
		if (last() < 1) return 0;
		let index = 0;
		while (index < last() - 1 && x > middle(index + 1)) index++;
		return index + (x - middle(index)) / (middle(index + 1) - middle(index));
	};

	/** The tab the lens rests on, or is on its way to. */
	let chosen = clamp(selected, 0, last());
	/** The tab that was chosen when the finger came down. */
	let before = chosen;
	let held = false;
	/** The lens's middle less the finger's place, kept while it is dragged. */
	let grab = 0;
	/** Where the finger first wanted the lens, to tell how far it was dragged since. */
	let origin = 0;
	/** The finger went down away from the lens: it flies to that tab before it keeps to the finger. */
	let catching = false;
	/**
	 * The lens flew to the finger's tab and has not been dragged since: its shape
	 * is still the flight's. Where the finger came down, to tell a drag.
	 */
	let flew = false;
	let landed = 0;
	/** A lens come under a still finger has swung out, and is coming to rest. */
	let poised = false;
	/**
	 * The selection is a lens of glass, not a flat capsule: from the finger's
	 * coming down until `until` on the clock, a moment after it lets go.
	 */
	let glass = false;
	let clock = 0;
	let began = 0;
	let until = 0;
	/** When it stopped being glass. */
	let ended = -1;
	/** Where the lens was when it set off, and where the finger is. */
	let from = 0;
	let finger = 0;
	/** Nothing is moving, and nothing was asked since. */
	let still = false;

	const x: Moving = { value: middle(chosen), velocity: 0 };
	let target = x.value;
	/** How wide the lens rests: its tab's button, and the one it is going to. */
	const wide: Moving = { value: buttons[chosen].width, velocity: 0 };
	let rest = wide.value;
	const press: Moving = { value: 0, velocity: 0 };
	const lift: Moving = { value: 0, velocity: 0 };
	const rim: Moving = { value: 0, velocity: 0 };
	const fill: Moving = { value: 1, velocity: 0 };
	const glow: Moving = { value: 0, velocity: 0 };
	const optic: Moving = { value: 0, velocity: 0 };
	/** The jelly: how much wider the lens is than it should be, and how much shorter. */
	const jelly: Moving = { value: 0, velocity: 0 };
	const squat: Moving = { value: 0, velocity: 0 };
	const lean: Moving = { value: 0, velocity: 0 };
	from = finger = x.value;

	const scale = () => 1 + (BAR.swell * press.value + BAR.widen * Math.abs(lean.value)) / width;

	/**
	 * The tab a point of the bar is on, as UIKit finds it: all over its own
	 * button the tab that was chosen when the finger came down; elsewhere the
	 * first button the point is on (they lie over one another); between two,
	 * the nearer.
	 */
	const over = (own: number, first = before) => {
		const away = (index: number) => {
			const button = buttons[index];
			return Math.max(button.x - own, own - button.x - button.width, 0);
		};
		if (first >= 0 && away(first) === 0) return first;
		let found = 0;
		for (let index = 1; index <= last(); index++) if (away(index) < away(found)) found = index;
		return found;
	};
	/** The tab a finger is on: the finger is on the bar as it is then, swollen and leaning. */
	const under = (at: number) =>
		over(width / 2 + (at - width / 2 - BAR.lean * lean.value) / scale());

	const reach = (at: number) => {
		const low = middle(0);
		const high = middle(last());
		// Past the end tabs the lens gives a little, less and less.
		const over = at < low ? at - low : at > high ? at - high : 0;
		const give = LENS.overrun * (1 - Math.exp(-Math.abs(over) / 40)) * Math.sign(over);
		return clamp(at, low, high) + give;
	};

	function down(at: number) {
		still = false;
		held = true;
		glass = true;
		began = clock;
		from = x.value;
		finger = clamp(at, 0, width);
		before = chosen;
		// A finger on the lens takes it where it holds it; elsewhere the lens
		// comes to the tab the finger is on, and keeps that far from the finger.
		const on = Math.abs(at - x.value) <= wide.value / 2;
		grab = (on ? x.value : middle(under(finger))) - at;
		catching = flew = !on;
		landed = at;
		target = reach(at + grab);
		origin = target;
	}

	function move(at: number) {
		if (!held) return;
		still = false;
		finger = clamp(at, 0, width);
		target = reach(at + grab);
		if (Math.abs(at - landed) > LENS.caught) flew = false;
	}

	/** The lens stays glass a moment after it is let go: longer the further it had to fly. */
	function linger() {
		const tabs = Math.abs(target - from) / pitch();
		until = Math.max(clock + LINGER.least, began + LINGER.base + LINGER.tab * tabs);
	}

	/** Lets go: the tab under the finger is picked, and the lens goes to it. */
	function up(at?: number) {
		if (!held) return;
		still = false;
		held = false;
		if (at !== undefined) finger = clamp(at, 0, width);
		const index = under(finger);
		target = middle(index);
		rest = buttons[index].width;
		linger();
		if (index !== chosen) {
			chosen = index;
			onSelect(index);
		} else onReselect(index);
	}

	/** The touch was taken away (a system gesture): back to the tab it was on. */
	function cancel() {
		if (!held) return;
		still = false;
		held = false;
		catching = false;
		target = middle(chosen);
		rest = buttons[chosen].width;
		linger();
	}

	/**
	 * Where the pages are, in tabs (2.5 is half way from the third to the
	 * fourth): with no finger on the bar the capsule sits there.
	 */
	function follow(to: number, animate: boolean) {
		const at = clamp(to, 0, last());
		const index = Math.round(at);
		const whole = Math.abs(at - index) < 1e-3;
		if (held) {
			// The finger keeps the lens. What is selected is still told: it is
			// what the finger's tab is held against when it lets go, and where
			// the lens goes back to if the touch is taken away.
			if (whole) chosen = index;
			return;
		}
		const there = place(at);
		if (whole) {
			if (index === chosen && (glass || Math.abs(target - there) < 1e-3)) return;
			before = chosen;
			chosen = index;
		}
		target = there;
		rest = breadth(at);
		still = false;
		if (animate && whole) {
			// A tab picked from outside (a link, the keyboard): the lens flies there, as for a tap.
			glass = true;
			began = clock;
			from = finger = x.value;
			linger();
		} else {
			glass = false;
			x.value = there;
			x.velocity = 0;
			wide.value = rest;
			wide.velocity = 0;
		}
	}

	/** The bar is another width, or its tabs are (other names): the lens keeps its tab. */
	function resize(next: Layout) {
		still = false;
		const at = position(x.value);
		const to = position(target);
		({ width, buttons } = next);
		chosen = clamp(chosen, 0, last());
		before = clamp(before, 0, last());
		x.value = place(clamp(at, 0, last()));
		target = place(clamp(to, 0, last()));
		wide.value = breadth(clamp(at, 0, last()));
		rest = breadth(clamp(to, 0, last()));
	}

	/** Moves everything on by `dt` seconds. */
	function advance(dt: number) {
		// A late frame is not one long step: the jelly would be pulled too hard.
		let left = Math.min(dt, 0.1);
		while (left > 1e-6) {
			const h = Math.min(left, 1 / 120);
			left -= h;
			clock += h;
			const before = x.velocity;
			step(x, target, held && !catching ? SPRINGS.follow : SPRINGS.travel, h);
			if (catching && !flew && Math.abs(x.value - target) < LENS.caught) catching = false;
			if (!held && glass && clock >= until) {
				glass = false;
				ended = clock;
			}
			// The jelly is pulled by the lens's change of speed, and which way
			// matters. A lens that flies (to a tab a finger came down on, or
			// home) is thinned by speeding up to the right and widened by
			// speeding up to the left; one kept to a finger the other way round.
			const flying = flew || !held;
			const pull = flying
				? clamp(((before - x.velocity) / h) * JELLY.fly, -JELLY.far, JELLY.far)
				: clamp(((x.velocity - before) / h) * JELLY.pull, -JELLY.thin, JELLY.wide);
			// Once it has come under a finger that keeps still, it finishes the
			// swing it is in, and from there comes to rest without another.
			const come = held && Math.abs(x.value - target) < 1 && Math.abs(x.velocity) < 30;
			if (!flying || !come) poised = false;
			const ring = !glass
				? SPRINGS.settle
				: !flying
					? SPRINGS.jelly
					: poised
						? SPRINGS.poise
						: SPRINGS.wobble;
			const [flat, tall] = flying ? JELLY.flown : JELLY.kept;
			const swing = jelly.velocity;
			step(jelly, glass ? pull : 0, ring, h);
			if (come && swing * jelly.velocity <= 0) poised = true;
			// In flight its height swings longer than its width.
			const bob = ring === SPRINGS.wobble ? SPRINGS.bounce : ring;
			step(squat, glass ? pull * (pull > 0 ? flat : tall) : 0, bob, h);
			step(press, held ? 1 : 0, held ? SPRINGS.press : SPRINGS.release, h);
			step(lift, glass ? 1 : 0, glass ? SPRINGS.lift : SPRINGS.sink, h);
			step(rim, glass ? 1 : 0, glass ? SPRINGS.lift : SPRINGS.quench, h);
			// The rim goes out at once; the glass stays glass a moment longer,
			// and then the capsule's fill comes back in two steps: most of it
			// as the lens sinks, the rest once it has sunk.
			const bare = glass || clock < ended + LENS.pause;
			// A lens that stays where it is loses its fill as slowly as it lifts.
			const away = Math.abs(target - from) > LENS.caught;
			step(optic, bare ? 1 : 0, bare ? SPRINGS.fill : SPRINGS.sink, h);
			step(
				fill,
				bare ? 0 : lift.value > LENS.sunk ? LENS.half : 1,
				!glass ? SPRINGS.refill : away ? SPRINGS.fill : SPRINGS.lift,
				h
			);
			step(glow, held ? 1 : 0, held ? SPRINGS.glow : SPRINGS.fade, h);
			step(lean, held ? clamp((target - origin) / width, -1, 1) : 0, SPRINGS.lean, h);
			// Under a finger the lens is as wide as the tab the finger is on. One
			// that flies is no wider than the tab its middle is over (the left
			// one, where two lie over each other): it comes to a wider tab still
			// narrow, and widens there, more slowly.
			const aloft = glass && (!held || catching || flew);
			const aim = held ? buttons[under(finger)].width : rest;
			const now = aloft ? Math.min(aim, buttons[over(x.value, -1)].width) : aim;
			step(wide, now, aloft && now > wide.value ? SPRINGS.broaden : SPRINGS.breadth, h);
		}
		still =
			!held &&
			!glass &&
			resting(x, target, 0.02) &&
			resting(wide, rest, 0.02) &&
			resting(press, 0, 0.0005) &&
			resting(lift, 0, 0.0005) &&
			resting(rim, 0, 0.0005) &&
			resting(fill, 1, 0.0005) &&
			resting(glow, 0, 0.0005) &&
			resting(optic, 0, 0.0005) &&
			resting(jelly, 0, 0.0005) &&
			resting(squat, 0, 0.0005) &&
			resting(lean, 0, 0.001);
		if (still) {
			x.value = target;
			wide.value = rest;
			wide.velocity = 0;
			x.velocity = press.value = press.velocity = lift.value = lift.velocity = 0;
			rim.value = rim.velocity = glow.value = glow.velocity = fill.velocity = 0;
			fill.value = 1;
			optic.value = optic.velocity = 0;
			jelly.value = jelly.velocity = lean.value = lean.velocity = 0;
			squat.value = squat.velocity = 0;
		}
	}

	/** Everything at once where it was going: for those who asked for less motion. */
	function settle() {
		x.value = target;
		wide.value = held ? buttons[under(finger)].width : rest;
		wide.velocity = 0;
		if (!held) glass = false;
		x.velocity = press.velocity = lift.velocity = jelly.velocity = lean.velocity = 0;
		rim.velocity = fill.velocity = glow.velocity = 0;
		press.value = glow.value = held ? 1 : 0;
		lift.value = rim.value = optic.value = glass ? 1 : 0;
		optic.velocity = 0;
		fill.value = glass ? 0 : 1;
		jelly.value = lean.value = squat.value = squat.velocity = 0;
		still = !held;
	}

	function frame(): Frame {
		const up = clamp(lift.value, 0, 1.2);
		const stretch = clamp(jelly.value, -JELLY.most, JELLY.most);
		const halfWidth = (wide.value / 2 + LENS.lift * up) * (1 + stretch);
		// A wider lens is shorter, a thinner one taller.
		const tall = 1 - clamp(squat.value, -JELLY.most, JELLY.most);
		return {
			scale: scale(),
			lean: BAR.lean * lean.value,
			press: clamp(press.value, 0, 1),
			x: x.value,
			halfWidth,
			halfHeight: (LENS.height / 2 + LENS.lift * up) * tall,
			wide: wide.value,
			lift: clamp(lift.value, 0, 1),
			glass: clamp(optic.value, 0, 1),
			rim: clamp(rim.value, 0, 1),
			fill: clamp(fill.value, 0, 1),
			glowAt: finger,
			glow: clamp(glow.value, 0, 1)
		};
	}

	return {
		down,
		move,
		up,
		cancel,
		follow,
		resize,
		advance,
		settle,
		frame,
		/** Nothing is moving: no need to draw again until something is asked. */
		get still() {
			return still;
		}
	};
}
