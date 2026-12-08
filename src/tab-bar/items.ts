/**
 * The tabs' icons and names, drawn once as a picture of ink: where the
 * alpha is 1 there is ink, whatever colour the shader then gives it (white
 * or black on the bar, the tint under the lens).
 *
 * The picture covers the bar's box. Apple sets a tab so (UIKit's own
 * frames, read from its view tree): each tab has a button (`layout.ts`),
 * which is the resting selection too; the symbol is in a box 40 by 30, 9
 * below the bar's top, set about the button's middle by its own width, a
 * whole number of points into the button; the name is a label in the
 * system's face, 10 points, medium (semibold on the selected tab), its
 * baseline 48 2/3 below the bar's top. The label is as wide as its words, to
 * the next whole pixel, and starts a whole number of points into the
 * button.
 */
import type { Button } from './layout.ts';
import { BAR } from './metrics.ts';

export type Icon = {
	/**
	 * The picture's address (SVG, PNG, anything an `<img>` shows). Only its
	 * alpha is used: the bar gives the ink its colour. It is fitted, in
	 * proportion, into the tab's symbol box, 40 points by 30.
	 */
	src: string;
	/**
	 * How wide the icon is taken to be when it is centred, in points, where
	 * that is not the picture's whole width: an SF Symbol's alignment
	 * rectangle, which UIKit centres it by.
	 */
	align?: number;
};

/** A tab as it is drawn: its name and its icon. */
export type Item = { label: string; icon: Icon };

export const ITEM = {
	symbol: { width: 40, height: 30, top: 9 },
	/** The names' letters stand this far below the bar's top. */
	baseline: 48.67,
	/**
	 * The system's medium and semibold are 510 and 590 of its weight. An
	 * engine that draws a weight between the named ones too heavy (Chrome
	 * does) is given the named weight next to it, the letters set apart to
	 * the same width.
	 */
	exact: {
		plain: { font: '510 10px system-ui, -apple-system, sans-serif', tracking: 0 },
		selected: { font: '590 10px system-ui, -apple-system, sans-serif', tracking: 0 }
	},
	named: {
		plain: { font: '500 10px system-ui, -apple-system, sans-serif', tracking: 0.012 },
		selected: { font: '600 10px system-ui, -apple-system, sans-serif', tracking: -0.012 }
	}
} as const;

let faces: (typeof ITEM)['exact' | 'named'] | undefined;

/** The faces this engine draws the names in: the exact weights, where it draws them as they are. */
function facesHere() {
	if (faces) return faces;
	const canvas = document.createElement('canvas');
	canvas.width = 240;
	canvas.height = 48;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	const ink = (font: string) => {
		if (!ctx) return 0;
		ctx.setTransform(4, 0, 0, 4, 0, 0);
		ctx.clearRect(0, 0, 60, 12);
		ctx.font = font;
		ctx.fillText('Hamburg', 1, 10);
		const data = ctx.getImageData(0, 0, 240, 48).data;
		let sum = 0;
		for (let at = 3; at < data.length; at += 4) sum += data[at];
		return sum;
	};
	// Ten of a weight's hundred add a hundredth of ink or so, not a tenth.
	faces = ink(ITEM.exact.plain.font) > 1.07 * ink(ITEM.named.plain.font) ? ITEM.named : ITEM.exact;
	return faces;
}

const fits = (words: number, pixel: number) => Math.ceil(words * pixel - 1e-3) / pixel;

/**
 * How wide each name is, plain or as the selected one, to the next whole
 * pixel of a screen with `pixel` of them to a point: UIKit's label. It is
 * measured in the exact weight whatever the names are drawn in: an engine
 * that draws that weight too heavy still measures it right, and the named
 * weight beside it can be a pixel wider.
 */
function widths(tabs: readonly Item[], pixel: number, selected: boolean) {
	const ctx = document.createElement('canvas').getContext('2d');
	if (!ctx) return tabs.map(() => 0);
	ctx.font = ITEM.exact[selected ? 'selected' : 'plain'].font;
	return tabs.map((tab) => fits(ctx.measureText(tab.label).width, pixel));
}

/** How wide each name is in the plain face: the tabs' buttons are sized by it. */
export const measureNames = (tabs: readonly Item[], pixel: number) => widths(tabs, pixel, false);

/** Each icon's picture, loaded once; nothing where it cannot be loaded. */
const pictures = new Map<string, Promise<HTMLImageElement | null>>();

function picture(url: string) {
	let wait = pictures.get(url);
	if (!wait) {
		wait = new Promise((done) => {
			const image = new Image();
			// Read as the graphics card must be allowed to read it: a picture
			// from another site needs that site's leave (CORS).
			image.crossOrigin = 'anonymous';
			image.decoding = 'async';
			image.onload = () => done(image);
			image.onerror = () => {
				// Not kept: the next bar to ask may find the picture there.
				pictures.delete(url);
				done(null);
			};
			image.src = url;
		});
		pictures.set(url, wait);
	}
	return wait;
}

/**
 * Draws the tabs into `canvas`, `scale` pixels to a point, each in its
 * button, for a bar `width` wide on a screen of `pixel` pixels to a point.
 */
export async function drawItems(
	canvas: HTMLCanvasElement | OffscreenCanvas,
	tabs: readonly Item[],
	buttons: readonly Button[],
	width: number,
	scale: number,
	/** Draw every tab as the selected one is drawn. */
	selected = false,
	pixel = scale
) {
	const icons = await Promise.all(tabs.map((tab) => picture(tab.icon.src)));
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(BAR.height * scale);
	const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null;
	if (!ctx) return;
	ctx.setTransform(canvas.width / width, 0, 0, canvas.height / BAR.height, 0, 0);
	ctx.clearRect(0, 0, width, BAR.height);
	ctx.fillStyle = '#000';
	const face = facesHere()[selected ? 'selected' : 'plain'];
	ctx.font = face.font;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	if ('letterSpacing' in ctx) ctx.letterSpacing = `${face.tracking}px`;
	// Engines round a baseline to a pixel each its own way: a quarter of a
	// pixel above the row the letters stand on, they all round to that row.
	const baseline = (Math.round(ITEM.baseline * scale) - 0.25) / scale;
	// A half is rounded up, and a hair less than a half too: the numbers
	// here are thirds of a point, and do not come out exact.
	const whole = (value: number) => Math.floor(value + 0.5 + 1e-3);
	const names = widths(tabs, pixel, selected);
	tabs.forEach((tab, index) => {
		const { x, width: button } = buttons[index];
		const icon = icons[index];
		if (icon?.naturalWidth && icon.naturalHeight) {
			// The picture is fitted into the symbol's box; `grain` is how many
			// of its pixels that leaves to a point.
			const { symbol } = ITEM;
			const grain = Math.max(icon.naturalWidth / symbol.width, icon.naturalHeight / symbol.height);
			const wide = icon.naturalWidth / grain;
			const tall = icon.naturalHeight / grain;
			// The icon's own width is centred, a whole number of points into
			// the button, as the name is; in its picture the icon starts a
			// whole number of the picture's pixels in.
			const across = tab.icon.align ?? wide;
			const inside = Math.floor(((wide - across) / 2) * grain + 1e-3) / grain;
			ctx.drawImage(
				icon,
				x + whole((button - across) / 2) - inside,
				symbol.top + (symbol.height - tall) / 2,
				wide,
				tall
			);
		}
		const words = Math.min(button, names[index]);
		ctx.fillText(tab.label, x + whole((button - words) / 2), baseline, button);
	});
}
