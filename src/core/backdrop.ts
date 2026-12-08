/**
 * A copy of the page under a piece of glass, painted into a canvas: glass
 * bends and frosts what is behind it, and a page cannot be read back from
 * the screen, so it is drawn again from the DOM.
 *
 * The copy is painted in DOM order: solid and vertical gradient
 * backgrounds, images (as `object-fit` lays them out, greyed or dimmed as
 * their `filter` says), canvases, and text, word by word in its own font.
 * Not everything a browser can draw is copied (borders, line art and
 * shadows are left out); behind frosted, bent glass that is not missed.
 *
 * A picture from another site, shown without that site's leave to read it
 * (CORS), is left out: one such picture in the copy and the browser lets
 * nobody read the copy again.
 */

import { transparent } from './colour.ts';

/** A canvas's drawing context, on the page or off it. */
export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type Rect = { left: number; top: number; right: number; bottom: number };

const meets = (a: Rect, b: Rect) =>
	a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Vertical CSS gradients, as computed styles write them. */
function gradient(ctx: Context2D, value: string, box: DOMRect): CanvasGradient | null {
	const inner = value.match(/^linear-gradient\((.*)\)$/)?.[1];
	if (!inner) return null;
	// Split on commas outside parentheses.
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === '(') depth++;
		else if (inner[i] === ')') depth--;
		else if (inner[i] === ',' && depth === 0) {
			parts.push(inner.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(inner.slice(start).trim());
	// The first part may say which way the gradient runs, and in which
	// colour space it is mixed (`to bottom in oklab`): only downwards is copied.
	if (/^(to |-?[\d.]+(deg|grad|rad|turn)|in )/.test(parts[0])) {
		const way = parts[0].replace(/\s*\bin\s.*$/, '');
		if (way && way !== 'to bottom' && way !== '180deg') return null;
		parts.shift();
	}
	const fill = ctx.createLinearGradient(0, box.top, 0, box.bottom);
	try {
		parts.forEach((part, i) => {
			// A stop is a colour and, after it, where it is: `rgb(0, 0, 0) 40%`.
			const at = part.match(/\s(-?[\d.]+(?:%|px))$/)?.[1];
			const colour = at ? part.slice(0, -at.length).trim() : part;
			let offset = parts.length > 1 ? i / (parts.length - 1) : 0;
			if (at?.endsWith('%')) offset = parseFloat(at) / 100;
			else if (at?.endsWith('px')) offset = parseFloat(at) / Math.max(1, box.height);
			fill.addColorStop(Math.min(1, Math.max(0, offset)), colour);
		});
	} catch {
		// A stop this canvas cannot read (a hint, two places, a colour it does not know).
		return null;
	}
	return fill;
}

/**
 * Whether a picture may be copied. One from another site that was not
 * asked for with `crossorigin` would close the copy to reading.
 */
function open(img: HTMLImageElement) {
	if (img.crossOrigin !== null) return true;
	try {
		const url = new URL(img.currentSrc || img.src, document.baseURI);
		return url.origin === location.origin || url.protocol === 'data:';
	} catch {
		return false;
	}
}

/** Canvases found to hold what may not be read: they stay so. */
const closed = new WeakSet<HTMLCanvasElement>();
let probe: CanvasRenderingContext2D | null = null;

/** Whether a canvas may be copied: tried on a canvas of one pixel, which is thrown away if it is closed by it. */
function readable(canvas: HTMLCanvasElement) {
	if (closed.has(canvas)) return false;
	probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!probe) return false;
	try {
		probe.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1);
		probe.getImageData(0, 0, 1, 1);
		return true;
	} catch {
		closed.add(canvas);
		probe = null;
		return false;
	}
}

function picture(ctx: Context2D, img: HTMLImageElement, box: DOMRect) {
	if (!img.complete || !img.naturalWidth || !open(img)) return;
	const fit = getComputedStyle(img).objectFit;
	let { width, height } = box;
	if (fit === 'cover' || fit === 'contain') {
		const scale = (fit === 'cover' ? Math.max : Math.min)(
			box.width / img.naturalWidth,
			box.height / img.naturalHeight
		);
		width = img.naturalWidth * scale;
		height = img.naturalHeight * scale;
	}
	ctx.save();
	ctx.beginPath();
	ctx.rect(box.left, box.top, box.width, box.height);
	ctx.clip();
	ctx.drawImage(
		img,
		box.left + (box.width - width) / 2,
		box.top + (box.height - height) / 2,
		width,
		height
	);
	// A picture greyed or dimmed by a CSS filter is copied so with blend
	// modes: canvas filters are not on every engine.
	const filter = getComputedStyle(img).filter;
	const grey = Number(filter.match(/grayscale\(([\d.]+)\)/)?.[1] ?? 0);
	const light = Number(filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1);
	ctx.fillStyle = '#000';
	if (grey > 0) {
		ctx.globalCompositeOperation = 'saturation';
		ctx.globalAlpha = Math.min(1, grey);
		ctx.fillRect(box.left, box.top, box.width, box.height);
	}
	if (light < 1) {
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1 - Math.max(0, light);
		ctx.fillRect(box.left, box.top, box.width, box.height);
	}
	ctx.restore();
}

function words(ctx: Context2D, node: Text, style: CSSStyleDeclaration, area: Rect) {
	const text = node.data;
	if (!text.trim()) return;
	ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
	ctx.fillStyle = style.color;
	ctx.textBaseline = 'middle';
	// Each word is put where its box starts, whichever way its language runs.
	ctx.textAlign = 'left';
	const range = document.createRange();
	const pattern = /\S+/g;
	for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
		range.setStart(node, match.index);
		range.setEnd(node, match.index + match[0].length);
		const box = range.getBoundingClientRect();
		if (!box.width || !meets(box, area)) continue;
		ctx.fillText(match[0], box.left, box.top + box.height / 2, box.width + 1);
	}
}

/**
 * Paints into `ctx` (whose canvas covers `area`, in viewport CSS pixels, at
 * `scale` canvas pixels to each) everything under `area` within `roots`,
 * but for `skip` (the glass itself) and what is in it.
 */
export function paintBackdrop(
	ctx: Context2D,
	area: DOMRect,
	roots: readonly Element[],
	scale: number,
	skip: Element,
	/** The colour where nothing is drawn (the screen's own); clear without it. */
	ground?: string
) {
	ctx.setTransform(scale, 0, 0, scale, -area.left * scale, -area.top * scale);
	ctx.clearRect(area.left, area.top, area.width, area.height);
	if (ground) {
		ctx.fillStyle = ground;
		ctx.fillRect(area.left, area.top, area.width, area.height);
	}
	// Room for the glass to bend in what lies just past the edges.
	const reach: Rect = {
		left: area.left - 24,
		top: area.top - 24,
		right: area.right + 24,
		bottom: area.bottom + 24
	};
	// A box that cuts off what runs out of it (a scroller, a carousel) cuts
	// it off in the copy too. The page's own (`html`, `body`) do not: what
	// they cut off is the screen's to cut.
	const page: Element[] = [document.documentElement, document.body];
	let cut = 0;
	const walk = (el: Element) => {
		if (el === skip) return;
		const box = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
			return;
		}
		const inside = meets(box, reach);
		const cuts = style.overflow !== 'visible' && !page.includes(el);
		if (cuts) {
			if (!inside) return;
			ctx.save();
			cut++;
			ctx.beginPath();
			ctx.rect(box.left, box.top, box.width, box.height);
			ctx.clip();
		}
		if (inside) {
			if (!transparent(style.backgroundColor)) {
				ctx.fillStyle = style.backgroundColor;
				ctx.fillRect(box.left, box.top, box.width, box.height);
			}
			// A gradient given a size of its own is a drawn line, not a fill:
			// it is left out.
			if (style.backgroundImage.startsWith('linear-gradient') && style.backgroundSize === 'auto') {
				const fill = gradient(ctx, style.backgroundImage, box);
				if (fill) {
					ctx.fillStyle = fill;
					ctx.fillRect(box.left, box.top, box.width, box.height);
				}
			}
			if (el instanceof HTMLImageElement) picture(ctx, el, box);
			else if (el instanceof HTMLCanvasElement && el.width && readable(el)) {
				ctx.drawImage(el, box.left, box.top, box.width, box.height);
			}
		}
		for (const child of el.childNodes) {
			if (child.nodeType === Node.TEXT_NODE) {
				if (inside && style.color && !transparent(style.color))
					words(ctx, child as Text, style, reach);
			} else if (child instanceof Element) walk(child);
		}
		if (cuts) {
			ctx.restore();
			cut--;
		}
	};
	try {
		for (const root of roots) walk(root);
	} finally {
		// Whatever went wrong, the canvas is not left cut to some box.
		while (cut-- > 0) ctx.restore();
	}
}

/**
 * How light a part of the copy is: the mean of its pixels' brightness as
 * the screen encodes it (0 to 255). The box is in the canvas's own pixels.
 */
export function brightness(ctx: Context2D, x: number, y: number, width: number, height: number) {
	const { data } = ctx.getImageData(x, y, Math.max(1, width), Math.max(1, height));
	let sum = 0;
	let count = 0;
	// Every seventh pixel is enough for a mean.
	for (let p = 0; p < data.length; p += 28) {
		sum += 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
		count++;
	}
	return count ? sum / count : 0;
}
