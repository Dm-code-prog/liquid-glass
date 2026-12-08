/**
 * Draws the tab bar: one rectangle the size of the stage, every pixel of
 * it worked out by `shader.ts`. It is given the page behind the bar as a
 * picture (frosted here, once for each picture) and the tabs' symbols and
 * names as three more.
 *
 * It asks nothing of the page, so it runs in a worker as well as on it.
 */
import { createFrost } from '../core/frost.ts';
import { createSurface, type Picture } from '../core/gl.ts';
import type { Rgb } from '../core/colour.ts';
import type { Look } from './look.ts';
import {
	LENS,
	LENS_GLINT,
	LENS_HUE,
	LENS_LIGHT,
	LENS_SHADE,
	OPTICS,
	PRESSED,
	SHADOW,
	VEIL
} from './metrics.ts';
import { FRAGMENT, TABS_MOST } from './shader.ts';

export type Box = [x: number, y: number, width: number, height: number];

/** Everything that changes from one frame to the next. */
export type Scene = {
	/** The bar at rest, on the stage (points). */
	bar: Box;
	/** How many tabs there are. */
	count: number;
	/** The bar's scale about its middle, and how far it has moved. */
	scale: number;
	shift: number;
	/** The lens: its middle, half sizes and how lifted it is. */
	lens: Box;
	lift: number;
	/** The lens's lit rim, 0 to 1, and how filled the capsule is. */
	rim: number;
	fill: number;
	/** The light under a finger: its middle (on the stage, at rest), its strength, and the lens's width at rest. */
	glow: [x: number, strength: number, wide: number];
	/** How pressed the bar is, 0 to 1. */
	press: number;
	look: Look;
	tint: Rgb;
	/** The part of the stage the page's picture covers. */
	page: Box;
	/** For each tab: its middle, and where its part of the bar starts and ends, from the bar's left. */
	tabs: Float32Array;
};

export { TABS_MOST };

export type Renderer = ReturnType<typeof createRenderer>;

/** The frosted copy is kept at one texel a point: the blur leaves nothing finer. */
const FROST = 1;

/** The three pictures of the tabs, as the shader names them. */
const ITEMS = ['uItems', 'uItemsSelected', 'uItemsLarger'] as const;

/**
 * The share of red, green and blue each of the shader's thirteen steps
 * gives: each colour a bell round its own place (`OPTICS.hues`), red's out
 * from green's and blue's in.
 */
function spectrum([red, blue, spread]: readonly number[]) {
	const shares: number[] = [];
	const sums = [0, 0, 0];
	for (let step = -6; step <= 6; step++) {
		[-red, 0, blue].forEach((middle, colour) => {
			const share = Math.exp(-(((step - middle) / spread) ** 2));
			shares.push(share);
			sums[colour] += share;
		});
	}
	return shares.map((share, n) => share / sums[n % 3]);
}

/** Throws where the bar cannot be drawn (no WebGL, or a shader the graphics card will not take). */
export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas) {
	const surface = createSurface(canvas);
	const bar = surface.link(FRAGMENT);
	const frost = createFrost(surface);
	const page = surface.texture();
	// Until the tabs' pictures come there is no ink.
	const items = ITEMS.map(() => {
		const made = surface.texture();
		surface.upload(made, new ImageData(1, 1));
		return made;
	});
	let hasPage = false;
	let dpr = 1;

	function resize(width: number, height: number, density: number) {
		dpr = density;
		const w = Math.max(1, Math.round(width * density));
		const h = Math.max(1, Math.round(height * density));
		if (canvas.width !== w || canvas.height !== h) {
			canvas.width = w;
			canvas.height = h;
		}
	}

	/**
	 * The tabs' symbols and names, ink in the alpha, over the bar's box:
	 * as they are on the bar, as the selected tab is drawn, and that drawn
	 * finer for the tab under the lifted lens.
	 */
	function setItems(pictures: readonly Picture[]) {
		pictures.forEach((picture, index) => surface.upload(items[index], picture));
	}

	/** The page behind the bar: a picture of the whole stage, `width` by `height` points. */
	function setPage(picture: Picture, width: number, height: number) {
		surface.upload(page, picture);
		hasPage = true;
		frost.blur(page, width * FROST, height * FROST, OPTICS.blur * FROST);
	}

	function draw(scene: Scene) {
		const { look } = scene;
		bar.use();
		bar.set('uRes', canvas.width, canvas.height);
		bar.set('uDpr', dpr);

		// Where things are.
		bar.set('uBar', ...scene.bar);
		bar.set('uPlatter', scene.scale, scene.shift, 0);
		bar.set('uLens', ...scene.lens);
		bar.set('uLift', scene.lift);
		bar.set('uLensOn', scene.rim);
		bar.set('uFill', scene.fill);
		// The light is the lifted lens's size, wherever the lens itself is.
		bar.set(
			'uGlow',
			scene.glow[0],
			scene.glow[2] / 2 + LENS.lift,
			LENS.height / 2 + LENS.lift,
			scene.glow[1]
		);
		bar.setEach('uTabs', scene.tabs);
		bar.set('uCount', scene.count);
		bar.set('uPageRect', ...scene.page);
		bar.set('uHasPage', hasPage ? 1 : 0);

		// How the glass looks over this page.
		bar.set('uAdd', look.add, look.add, look.add);
		bar.set('uGain', look.gain);
		bar.set('uChroma', look.chroma);
		bar.set('uInk', ...look.ink);
		bar.set('uInkAlpha', look.inkAlpha);
		bar.set('uTint', ...scene.tint);
		bar.set('uTintBias', look.tintBias);
		bar.set('uPill', ...look.pill);
		bar.set('uRim', ...look.rim);
		bar.set('uShadow', look.shadow, SHADOW.sigma, SHADOW.drop);
		bar.set('uPress', scene.press * PRESSED.light, scene.press * PRESSED.chroma);

		// The optics, as measured.
		bar.set('uBarWarp', ...OPTICS.bar);
		bar.set('uLensContent', ...OPTICS.content);
		bar.set('uLensBackdrop', ...OPTICS.backdrop);
		bar.set('uLensChroma', ...OPTICS.chroma);
		bar.setEach('uSpectrum', spectrum(OPTICS.hues));
		bar.set('uLensBend', OPTICS.bend);
		bar.set('uLensFan', ...OPTICS.fan);
		bar.set('uLensRing', ...OPTICS.ring);
		bar.set('uMagnify', LENS.magnify);
		bar.set('uLensHue', LENS_HUE);
		bar.set('uLensLight', ...LENS_LIGHT);
		bar.set('uLensGlint', ...LENS_GLINT);
		bar.set('uLensShade', ...LENS_SHADE);
		bar.set('uVeil', VEIL.grey, VEIL.inside, VEIL.rim, VEIL.outside);
		bar.set('uVeilReach', VEIL.depth, VEIL.reach, VEIL.power);

		bar.bind('uPage', 0, page);
		bar.bind('uFrost', 1, frost.texture);
		ITEMS.forEach((name, index) => bar.bind(name, 2 + index, items[index]));

		surface.fill(canvas.width, canvas.height);
	}

	return {
		resize,
		setItems,
		setPage,
		draw,
		finish: surface.finish,
		get lost() {
			return surface.lost;
		},
		release: () => surface.release()
	};
}
