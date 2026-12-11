/**
 * Apple's tab bar in numbers (points; one point is one CSS pixel), measured on a SwiftUI
 * `TabView` in the iOS 26.5 simulator (iPhone 17 Pro, 3x): see `tests/README.md`.
 */

/** The bar: a capsule, `margin` in from the screen's sides and foot. */
export const BAR = {
	height: 62,
	margin: 21,
	/** Under a finger the bar grows this much wider, about its middle. */
	swell: 14,
	/** A lens dragged the bar's whole width takes the bar `lean` after it, and makes it `widen` wider. */
	lean: 3.5,
	widen: 3.4
} as const;

/**
 * The tabs' buttons, as UIKit lays them out (the rule is in `layout.ts`). `edge`: from the
 * bar's end to the first. A button is its name (at least `least` wide) and `pad`, or `tight`
 * when buttons would lie more than `near` over one another. Equal buttons are a tab's share
 * of the bar and `equal` (`short` when every name is short). `most`: the furthest they may
 * lie over one another. Up to `few` tabs do not fill the screen: the bar is only as wide as
 * equal buttons of the widest name and `pad`, at least `floor` wide, lying `lap` over one
 * another.
 */
export const TABS = {
	edge: 4,
	least: 42,
	pad: 40,
	equal: 5,
	short: 8,
	near: 10,
	tight: 32,
	most: 20,
	few: 3,
	floor: 94,
	lap: 8
} as const;

/** How far past its own edges the glass looks when it judges how light the page is. */
export const SENSE = { reach: 10 };

/** The selection: a flat capsule at rest, a lens of glass when lifted. */
export const LENS = {
	/** At rest it is its tab's button (`TABS`), this tall. */
	height: 54,
	/** Lifted, it grows this much outward on every side (UIKit says 8; its rim measures 8.2). */
	lift: 8.2,
	/** In none of Apple's films is the lens taller than this, however quickly the taps come. */
	tallest: 77,
	/** The tabs under a lifted lens, each enlarged about its own middle (UIKit). */
	magnify: 1.16,
	/** How far past the end tabs' middles a dragged lens may go. */
	overrun: 6,
	/** A lens flying to a finger's tab is caught once this near; then it keeps to the finger. */
	caught: 7.25,
	/** A lens let go has sunk once lifted less than `sunk`; until then the capsule is filled only `half`. */
	sunk: 0.2,
	half: 0.66,
	/** Seconds a lens let go is bare glass before the capsule's fill starts back. */
	pause: 0.03
} as const;

/**
 * Seconds the lens stays glass: `base` after the finger came down, `tab` more
 * for each tab it had to fly, and at least `least` after it is let go.
 */
export const LINGER = { base: 0.207, tab: 0.0132, least: 0.008 };

/**
 * When the bar is at rest and need not be drawn again: nothing is `place` points from where
 * it will lie (a spring that still swings is at most a quarter of a pixel of three to a point
 * out), nor any light `light` of its whole (half a step of 255) from what it will be.
 */
export const REST = { place: 0.06, light: 0.002 };

/**
 * The lens's jelly. Kept to a finger, speeding up to the right widens it and to the left
 * thins it: `pull` for each point a second a second, to at most `wide` or `thin`. Flying, it
 * is the other way round: `fly`, to at most `far`. It never shows more than `most`. `flown`,
 * `kept`: how much shorter a wider lens is, and how much taller a thinner one.
 */
export const JELLY = {
	pull: 3.5e-5,
	wide: 3,
	thin: 3,
	fly: 1.16e-5,
	far: 0.332,
	most: 0.35,
	flown: [0.55, 0.485],
	kept: [1.96, 1.68]
};

/**
 * Apple's glass button (`.buttonStyle(.glass)`), measured as the bar was: a capsule `height`
 * tall, its label `pad` from each end; the symbol in a box `icon` square, `gap` before the
 * name; the name at `font` points, its baseline `baseline` below the capsule's middle. Under
 * a finger the button is `swell` points wider. The name is the glass's ink, and solid.
 */
export const BUTTON = {
	regular: { height: 34 + 1 / 3, pad: 12 },
	large: { height: 50 + 1 / 3, pad: 20 },
	icon: 20,
	gap: 7 + 2 / 3,
	font: 17,
	baseline: 6 + 1 / 6,
	swell: 15.6,
	/** A button's glass blurs the page less than the bar's (a Gaussian's sigma). */
	blur: 1.86
};

/**
 * The lens's optics. The tabs' part is fitted to `tests/reference/rim-line-*.png`, what is
 * behind the lens to `held-*.png`: a lens of four tabs, and the wider one of three.
 */
export const OPTICS = {
	/**
	 * The tabs are seen from further in, as through a round bevel: `[the bevel's depth, the
	 * amount, how far short of upright the bevel is at the rim, which way it bends: 0 out of
	 * the capsule, 1 out from the lens's middle]`.
	 */
	content: [10.93, 7.24, 0.1835, 0.363],
	/**
	 * Near the rim red, green and blue are three pictures of the tabs a little
	 * apart, drawn in thirteen steps: `[a step at the rim, the depth where they
	 * come together, how far up red goes (and blue down) for each point out]`.
	 */
	chroma: [0.5405, 11.84, 1.458],
	/** In those steps: how far out of green's picture red's is, how far in blue's, how widely each is spread. */
	hues: [1.45, 2.79, 2.545],
	/**
	 * What is behind the lens is seen from further out: `[how far, to what depth in
	 * full, the depth where that ends, the corner of the box the depth is measured
	 * in (the lens's own capsule, where it is as large)]`.
	 */
	backdrop: [3.57, 6.92, 14.4, 38],
	/**
	 * At its very rim the lens looks in, at the glass inside itself, and deeper it looks
	 * out: the bar's edge behind the lens is a closed, rounded curve. `[how far out at the
	 * rim (in, below 0), the depth where it looks out in full, the power of the way between]`.
	 */
	shallow: [-4.87, 5.04, 1.3],
	/** Which way out: 0 straight out of the capsule, 1 out of the oval inside it. */
	bend: 0.92,
	/**
	 * The spectrum near the rim, in five steps along it: `[strength at the rim, the depth it
	 * fades over (strength - depth / this), the step, how much more red is bent than green, and
	 * blue less]`.
	 */
	fan: [1.57, 8.4, 1.78, 0.09],
	/**
	 * The bar's rim, `[depth, amount, power]`: within `depth` of the edge the glass shows the
	 * page from further in, `amount` at the very edge, falling off as the `power` of the way in.
	 */
	bar: [8, -32, 1],
	/** The blur of the page behind the glass (a Gaussian's sigma). */
	blur: 3.3
};

/**
 * The lifted lens's rim, a hairline of white: `[strength along the light, how far in its
 * middle is, strength all round, how much of the page beside the bar comes through the lens]`.
 */
export const LENS_LIGHT = [0.2, 0.45, 0.28, 0.94];
/** The rim's light takes this much of the colour of what is under it. */
export const LENS_HUE = 0.7;
/** Above and below, the rim's light is tinged `[red, green, blue]` and this much stronger. */
export const LENS_GLINT = [0.5, 1, 0.85, 0.17];

/** Under a finger: the bar's glass this much lighter (a part of white), this much more of the page's colour. */
export const PRESSED = { light: 11 / 255, chroma: 0.1 };

/** The lifted lens's shadow on the glass round it: `[how dark at the rim, the distance it fades by e over]`. */
export const LENS_SHADE = [0.035, 5];

/**
 * A lifted lens's veil of this grey, by distance from its rim: `inside` from `depth` points
 * in, `rim` at the rim, `outside` just outside, dying as exp(-(distance / reach) ^ power).
 */
export const VEIL = {
	grey: 184 / 255,
	inside: 0.126,
	rim: 0.092,
	depth: 12,
	outside: 0.083,
	reach: 42,
	power: 1.5
};

/** Springs, as Apple gives them: response in seconds, damping ratio. */
export const SPRINGS = {
	/** The bar swelling under a finger, and letting go. */
	press: { response: 0.278, damping: 0.63 },
	release: { response: 0.385, damping: 0.64 },
	lift: { response: 0.243, damping: 1 },
	sink: { response: 0.25, damping: 1 },
	/** The lens's lit rim going out, the capsule's fill going and coming back, the light under a finger and its fading. */
	quench: { response: 0.03, damping: 1 },
	fill: { response: 0.1, damping: 1 },
	refill: { response: 0.08, damping: 1 },
	glow: { response: 0.06, damping: 1 },
	fade: { response: 0.36, damping: 1 },
	/** The lens kept to the finger, and flying. */
	follow: { response: 0.1, damping: 0.85 },
	travel: { response: 0.343, damping: 0.96 },
	/**
	 * The lens's shape ringing: under a finger; in flight (its width, and its
	 * height, which swings longer); coming to rest under a still finger; let go.
	 */
	jelly: { response: 1.09, damping: 0.377 },
	wobble: { response: 0.48, damping: 0.165 },
	bounce: { response: 0.46, damping: 0.04 },
	poise: { response: 0.67, damping: 1 },
	settle: { response: 0.43, damping: 0.22 },
	lean: { response: 0.37, damping: 1 },
	/**
	 * Unequal tabs: the lens taking the width of the finger's tab, or of a narrower
	 * one it flies to; and widening over a wider tab in flight, which is slower.
	 */
	breadth: { response: 0.18, damping: 1 },
	broaden: { response: 0.38, damping: 1 },
	/** The glass turning from dark to light, or back. */
	flip: { response: 0.45, damping: 1 }
} as const;

export type Variant = 'dark' | 'light';

/**
 * What the glass adds and how much of the page it lets through, by the backdrop's mean
 * brightness (0..255, as the screen encodes it): `[mean, add, gain]`, fitted to 86 measurements.
 */
export const TONE: Record<Variant, readonly (readonly [number, number, number])[]> = {
	dark: [
		[0, 19.1, 0.243],
		[16, 17.8, 0.281],
		[32, 17.9, 0.318],
		[48, 17.3, 0.349],
		[64, 16.6, 0.37],
		[80, 19.0, 0.376],
		[96, 30.9, 0.37],
		[112, 38.3, 0.354],
		[128, 45.5, 0.329],
		[144, 51.4, 0.293],
		[160, 57.7, 0.252],
		[176, 62.8, 0.21],
		[192, 68.1, 0.173],
		[208, 74.6, 0.142],
		[224, 81.9, 0.116],
		[240, 87.2, 0.094]
	],
	light: [
		[45, 160.9, 0.215],
		[64, 163.8, 0.234],
		[80, 164.1, 0.253],
		[96, 163.1, 0.273],
		[112, 168.3, 0.292],
		[128, 170.3, 0.301],
		[144, 176.3, 0.297],
		[160, 180.4, 0.279],
		[176, 185.5, 0.258],
		[192, 191.3, 0.237],
		[208, 197.5, 0.213],
		[224, 206.6, 0.182],
		[240, 214.5, 0.149],
		[255, 223.3, 0.117]
	]
};

/** How far a colour stands from its grey is kept by `at black + per level * mean` (fitted to twenty flat colours). */
export const CHROMA: Record<Variant, readonly [number, number]> = {
	dark: [0.72, -0.0012],
	light: [0.28, 0.0018]
};

/**
 * The page's mean brightness at which the glass turns, by scheme: light over `toLight`, dark
 * again under `toDark`, keeping what it is between (filmed over a grey going black to white).
 */
export const FLIP = {
	dark: { toLight: 222, toDark: 146 },
	light: { toLight: 125, toDark: 48 }
} as const;

/** The parts of the look that do not depend on the page. */
export const LOOK = {
	dark: {
		ink: [255, 255, 255],
		inkAlpha: 0.95,
		/** The selected tab: tint + half of what is under it + bias. */
		tintBias: 0,
		/** The resting capsule: the glass's grey * a + b, its colour * c. */
		pill: [0.958, 34.5, 1.117],
		/** The lit edge at its brightest: this, plus this much of the glass under it (fractions of white). */
		rim: [0.1012, 0.3116],
		/** The edge's light takes the glass's colour (1) or is white (0). */
		rimTint: 1
	},
	light: {
		ink: [0, 0, 0],
		inkAlpha: 0.902,
		tintBias: -127.5,
		pill: [1.124, -49.8, 1.196],
		rim: [0.651, -0.64],
		rimTint: 0
	}
} as const;

/**
 * The bar's shadow: its own shape, blurred (a Gaussian's sigma) and moved down. At its
 * darkest: `dark` under dark glass; under light glass stronger, less so the lighter the page.
 */
export const SHADOW = {
	sigma: 17.5,
	drop: 8.5,
	dark: 0.037,
	/** `[mean, strength]` from, to. */
	light: [
		[45, 0.197],
		[225, 0.137]
	],
	/** Over a mean from, to in the light scheme the strength goes down to this share. */
	pale: [228, 240, 0.5]
} as const;
