/** The tabs' icons and names as ink (alpha only), set by UIKit's own frames from its view tree. */
import type { Button } from './layout.ts';
import { BAR, BUTTON } from './metrics.ts';

export type Icon = {
	/**
	 * The picture's address (SVG, PNG, anything an `<img>` shows). Only its alpha is
	 * used: the bar gives the colour. It is fitted into a box 40 points by 30.
	 */
	src: string;
	/**
	 * The width the icon is centred by, in points, where that is not the
	 * picture's whole width: an SF Symbol's alignment rectangle.
	 */
	align?: number;
};

export type Item = { label: string; icon: Icon };
type Named = { label: string };

export const ITEM = {
	symbol: { width: 40, height: 30, top: 9 },
	/** Points below the bar's top. */
	baseline: 48.67,
	/**
	 * The system's medium and semibold are weights 510 and 590. An engine that draws a weight
	 * between the named ones too heavy (Chrome) gets the named one, tracked to the same width.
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
 * Each name's width to the next whole pixel, as UIKit's label is. Measured in the exact
 * weight whatever is drawn: an engine that draws it too heavy still measures it right.
 */
function widths(tabs: readonly Named[], pixel: number, selected: boolean) {
	const ctx = document.createElement('canvas').getContext('2d');
	if (!ctx) return tabs.map(() => 0);
	ctx.font = ITEM.exact[selected ? 'selected' : 'plain'].font;
	return tabs.map((tab) => fits(ctx.measureText(tab.label).width, pixel));
}

export const measureNames = (tabs: readonly Named[], pixel: number) => widths(tabs, pixel, false);

const pictures = new Map<string, Promise<HTMLImageElement | null>>();

function picture(url: string) {
	let wait = pictures.get(url);
	if (!wait) {
		wait = new Promise((done) => {
			const image = new Image();
			// A picture from another site reaches the graphics card only with that site's leave (CORS).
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

/** `scale`: the canvas's pixels to a point; `pixel`: the screen's. */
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
			const { symbol } = ITEM;
			const grain = Math.max(icon.naturalWidth / symbol.width, icon.naturalHeight / symbol.height);
			const wide = icon.naturalWidth / grain;
			const tall = icon.naturalHeight / grain;
			// Centred by its own width, a whole number of points into the button, as the
			// name is; the picture starts a whole number of its own pixels in.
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

const LABEL = `400 ${BUTTON.font}px system-ui, -apple-system, sans-serif`;

/** A button's name, as wide as it is set, to the next whole pixel. */
export function labelWidth(label: string, pixel: number) {
	const ctx = document.createElement('canvas').getContext('2d');
	if (!ctx || !label) return 0;
	ctx.font = LABEL;
	return fits(ctx.measureText(label).width, pixel);
}

/** A button's symbol and name as ink, in the middle of a capsule `width` by `height`. */
export async function drawLabel(
	canvas: HTMLCanvasElement | OffscreenCanvas,
	label: string,
	icon: Icon | undefined,
	width: number,
	height: number,
	scale: number
) {
	const image = icon ? await picture(icon.src) : null;
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(height * scale);
	const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null;
	if (!ctx) return;
	ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
	ctx.clearRect(0, 0, width, height);
	ctx.fillStyle = '#000';
	ctx.font = LABEL;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	const words = labelWidth(label, scale);
	const drawn = image?.naturalWidth && image.naturalHeight ? image : null;
	const lead = drawn ? BUTTON.icon + (label ? BUTTON.gap : 0) : 0;
	const snap = (value: number) => Math.round(value * scale) / scale;
	const left = snap((width - lead - words) / 2);
	if (drawn) {
		const grain = Math.max(drawn.naturalWidth, drawn.naturalHeight) / BUTTON.icon;
		const wide = drawn.naturalWidth / grain;
		const tall = drawn.naturalHeight / grain;
		ctx.drawImage(drawn, left + (BUTTON.icon - wide) / 2, snap((height - tall) / 2), wide, tall);
	}
	const baseline = (Math.round((height / 2 + BUTTON.baseline) * scale) - 0.25) / scale;
	if (label) ctx.fillText(label, snap(left + lead), baseline);
}
