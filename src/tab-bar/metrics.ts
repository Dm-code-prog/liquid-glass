/**
 * Apple's tab bar, in numbers (points; one point is one CSS pixel).
 *
 * Measured on the real thing: a SwiftUI `TabView` with four tabs in
 * the iOS 26.5 simulator (iPhone 17 Pro, 3x), photographed over calibration
 * pictures (flat greys, stripes, edges, grids) and filmed under a scripted
 * finger. Where UIKit's own values are known from its layer tree
 * (`_UILiquidLensView`), they are used and said so. `tests/README.md`
 * tells how to measure again.
 */

/** The bar: a capsule 62 tall, 21 in from the screen's sides and foot. */
export const BAR = {
	height: 62,
	margin: 21,
	/** Under a finger the bar grows this much wider, about its middle. */
	swell: 14,
	/**
	 * A lens dragged the bar's whole width from where the finger went down
	 * takes the bar this far after it, and makes it this much wider.
	 */
	lean: 3.5,
	widen: 3.4
} as const;

/**
 * The tabs' buttons, as UIKit lays four of them out (`layout.ts`). The
 * first starts `edge` in and the last ends as far from the other end. A
 * button is its name and `pad`, a name narrower than `least` counting as
 * that wide. While the widest of them, given to every tab, would lie no
 * more than `most` over the next, the buttons are equal: that wide, or a
 * tab's share of the bar and `equal` if that is more (and `short` when
 * every name is a short one). Otherwise each has its own width, and they
 * lie the same distance over one another, or apart; if that is more than
 * `near` over, a name gets `tight` round it and not `pad`, and less still
 * when even that would put them more than `most` over.
 */
export const TABS = {
	edge: 4,
	least: 42,
	pad: 40,
	equal: 5,
	short: 8,
	near: 10,
	tight: 32,
	most: 20
} as const;

/**
 * The glass looks at the page a little past its own edges when it judges
 * how light the page is: this far on every side.
 */
export const SENSE = { reach: 10 };

/** The selection: a flat capsule at rest, a lens of glass when lifted. */
export const LENS = {
	/** At rest it is its tab's button (`TABS`), this tall. */
	height: 54,
	/** Lifted: the selection grows this much outward on every side (UIKit says 8; its rim measures a fifth of a point more). */
	lift: 8.2,
	/** The tabs under a lifted lens, each enlarged about its own middle (UIKit). */
	magnify: 1.16,
	/** How far past the end tabs' middles a dragged lens may go. */
	overrun: 6,
	/** A lens flying to the tab a finger came down on is caught once it is this near; then it keeps to the finger. */
	caught: 7.25,
	/**
	 * A lens let go has sunk once it is lifted less than this; until then
	 * the capsule under it is filled only this much.
	 */
	sunk: 0.2,
	half: 0.66,
	/** Let go, the lens is bare glass this long (seconds) before the capsule's fill starts back. */
	pause: 0.03
} as const;

/**
 * The lens stays glass a moment after the finger lets go: until this long
 * (seconds) after the finger came down, and that much longer for each tab
 * it had to fly, and at least this long after it was let go.
 */
export const LINGER = { base: 0.207, tab: 0.0132, least: 0.008 };

/**
 * The lens is jelly, and which way it goes matters. Kept to a finger,
 * speeding up to the right (or slowing down on its way left) makes it wider
 * and flatter, speeding up to the left (or slowing down on its way right)
 * thinner and taller, and it rings after: `pull` is how hard a change of
 * speed (points a second, a second) pulls on it, to at most `wide` or
 * `thin`. Flying (to a tab a finger came down on, or home when let go) it
 * is the other way round: speeding up to the right thins it and to the left
 * widens it: `fly` is how hard, to at most `far`. It never shows more than
 * `most`; a thinner lens is taller and a wider one shorter: `flown` and
 * `kept` give how much shorter a wider lens is, and how much taller a
 * thinner one, for the two.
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
 * The lens's optics. The tabs' part was fitted to a calibration: a thin
 * upright line for every symbol and a white tint, photographed with the
 * lens's rim in nine places over it (`tests/reference/rim-line-*.png`).
 */
export const OPTICS = {
	/**
	 * The tabs: seen from further in, as glass with a round bevel bends
	 * light, by the bevel's slope, so the rim mirrors and squeezes them.
	 * `[the bevel's depth, the amount, how far short of upright the bevel is
	 * at the very rim, which way it bends: 0 out of the capsule, 1 out from
	 * the lens's middle]`.
	 */
	content: [10.93, 7.24, 0.1835, 0.363],
	/**
	 * Near the rim red, green and blue are three pictures of the tabs, a
	 * little apart and each spread thin, drawn in thirteen steps: `[a step in
	 * points at the rim, the depth where the pictures come together, how far
	 * up red goes (and blue down) for each point it goes out]`.
	 */
	chroma: [0.5405, 11.84, 1.458],
	/**
	 * In those steps: how far out of green's picture red's is, how far in
	 * blue's, and how widely each is spread.
	 */
	hues: [1.45, 2.79, 2.545],
	/**
	 * What is behind the lens is seen from further out: `[how far, down to
	 * what depth in full, the depth where that ends, the corner of the box
	 * the depth is measured in]`.
	 */
	backdrop: [3.4, 8, 20, 12],
	/** Which way out: 0 straight out of the capsule, 1 out of the oval inside it. */
	bend: 0.5,
	/**
	 * The spectrum near the rim: what is behind is spread along the rim in
	 * five steps, red to one side and blue to the other. `[strength at the
	 * rim, the depth over which it fades (strength - depth / this), the
	 * step in points, how much further red is bent than green]`.
	 */
	fan: [1.42, 10.2, 1.95, 0.09],
	/**
	 * The outermost ring shows the glass from inside the bar instead. It
	 * ends at a capsule inside the lens's own: `[how far in above and below,
	 * how far apart blue, green and red end, how far in the ring looks, how
	 * far in at the two ends]`.
	 */
	ring: [2.0, 0.65, 6, 8.8],
	/**
	 * The bar's own rim over the page: `[depth, amount, power]`. Within
	 * `depth` of the edge the glass shows the page from further in, `amount`
	 * at the very edge (so the edge mirrors what is under the bar's middle),
	 * falling off as the `power` of the way in.
	 */
	bar: [8, -32, 1],
	/** The page behind the glass is blurred this much (a Gaussian's sigma). */
	blur: 3.3
};

/**
 * The lifted lens's rim: a hairline of white `[strength along the light,
 * how far in its middle is, strength all round]`, and how much of the page
 * beside the bar comes through the lens.
 */
export const LENS_LIGHT = [0.2, 0.45, 0.28, 0.94];
/** The rim's light takes this much of the colour of what is under it. */
export const LENS_HUE = 0.7;
/** Above and below, the rim's light is tinged (this much of its red, green and blue) and this much stronger. */
export const LENS_GLINT = [0.5, 1, 0.85, 0.17];

/**
 * Under a finger the bar's glass is this much lighter (a part of white)
 * and lets this much more of the page's colour through.
 */
export const PRESSED = { light: 11 / 255, chroma: 0.1 };

/** The lifted lens's shadow on the glass round it: how dark at the rim, and the distance over which it fades by e. */
export const LENS_SHADE = [0.035, 5];

/**
 * The lifted lens spreads light: a veil of this grey over the glass, by
 * distance from the lens's rim. Inside it is `inside` strong from `depth`
 * points in and `rim` at the rim; outside it starts at `outside` and dies
 * away as exp(-(distance / reach) ^ power).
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
	/** The lens kept to the finger, and flying: to a finger put down elsewhere, or home. */
	follow: { response: 0.1, damping: 0.85 },
	travel: { response: 0.343, damping: 0.96 },
	/**
	 * The jelly: how the lens's shape rings under a finger, in flight (its
	 * width, and its height, which swings longer), coming to rest under a
	 * still finger once it has swung out, and let go.
	 */
	jelly: { response: 1.09, damping: 0.377 },
	wobble: { response: 0.48, damping: 0.165 },
	bounce: { response: 0.46, damping: 0.04 },
	poise: { response: 0.67, damping: 1 },
	settle: { response: 0.43, damping: 0.22 },
	lean: { response: 0.37, damping: 1 },
	/**
	 * Where the tabs are unequal: the lens taking the width of the tab a
	 * finger has come onto, or of a narrower one it flies to; and widening
	 * once it is over a wider tab in flight, which is slower.
	 */
	breadth: { response: 0.18, damping: 1 },
	broaden: { response: 0.38, damping: 1 },
	/** The glass turning from dark to light, or back. */
	flip: { response: 0.45, damping: 1 }
} as const;

export type Variant = 'dark' | 'light';

/**
 * How the glass looks over a backdrop of a given mean brightness (0..255,
 * as the screen encodes it): what it adds, and how much of the page it lets
 * through. Each row is `[mean, add, gain]`, fitted to 86 measurements: a
 * flat field of every grey, and a stripe of every grey over a field of
 * every grey (the fit is within 1 of 255 on average, 2 at worst).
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

/**
 * Colour comes through the glass by a measure of its own: how far a colour
 * stands from its grey is kept by `at black + per level * mean` (fitted to
 * twenty flat colours under each glass, within 3 of 255).
 */
export const CHROMA: Record<Variant, readonly [number, number]> = {
	dark: [0.72, -0.0012],
	light: [0.28, 0.0018]
};

/**
 * When the glass turns, on the mean brightness of the page (filmed over a
 * grey going slowly from black to white and back). It keeps what it is
 * over a wide band between: dark glass in the dark scheme turns light only
 * over a page lighter than 222, and dark again only under 146; in the light
 * scheme the two are 125 and 48.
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
		/**
		 * The lit edge at its brightest, where it faces up or down: this, plus
		 * this much of the glass under it (both as fractions of white).
		 */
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
 * The bar's shadow: the bar's own shape, blurred (a Gaussian's sigma) and
 * moved down. How dark it is at its darkest depends on the glass: faint
 * under dark glass, stronger under light glass, less so the lighter the
 * page, and halved again over a page that is nearly white in the light
 * scheme.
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
