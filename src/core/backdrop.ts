/**
 * A copy of the page under a piece of glass, drawn again from the DOM: it
 * cannot be read back from the screen. Borders, line art and shadows are left out.
 */

import { transparent } from './colour.ts';

export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type Rect = { left: number; top: number; right: number; bottom: number };

const meets = (a: Rect, b: Rect) =>
	a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Vertical CSS gradients, as computed styles write them. */
function gradient(ctx: Context2D, value: string, box: DOMRect): CanvasGradient | null {
	const inner = value.match(/^linear-gradient\((.*)\)$/)?.[1];
	if (!inner) return null;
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
	// The first part may be a direction (`to bottom in oklab`): only downwards is copied.
	if (/^(to |-?[\d.]+(deg|grad|rad|turn)|in )/.test(parts[0])) {
		const way = parts[0].replace(/\s*\bin\s.*$/, '');
		if (way && way !== 'to bottom' && way !== '180deg') return null;
		parts.shift();
	}
	const fill = ctx.createLinearGradient(0, box.top, 0, box.bottom);
	try {
		parts.forEach((part, i) => {
			// A stop: `rgb(0, 0, 0) 40%`.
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

/** A picture from another site without `crossorigin` would close the copy to reading (CORS). */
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

/** Tried on a canvas of one pixel, thrown away if that closes it. */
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
	// CSS filters are copied with blend modes: canvas filters are not on every engine.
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
	if (!text.trim()) return false;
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
	return true;
}

/** Asked of a copy as it is drawn: would the same picture, moved, do once the page has scrolled? */
export type Made = {
	/** What scrolls: an element, or the document (null). */
	scroller: Element | null;
	/**
	 * Left true where all that was drawn moves with the scroll: nothing outside what
	 * scrolls, nor held to the screen (`fixed`, `sticky`). One colour over the whole
	 * copy is let be: it is the same picture wherever it lies.
	 */
	rigid: boolean;
};

/**
 * Paints into `ctx` everything under `area` (viewport CSS pixels, `scale`
 * canvas pixels to each) within `roots`, but for `skip` (the glass) and what is in it.
 */
export function paintBackdrop(
	ctx: Context2D,
	area: DOMRect,
	roots: readonly Element[],
	scale: number,
	skip: Element,
	/** The colour where nothing is drawn; clear without it. */
	ground?: string,
	/** Only these elements are gone through (`watchNear` tells which may show); all of them without it. */
	only?: ReadonlySet<Element> | null,
	made?: Made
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
	// `html` and `body` do not clip the copy: what they cut off is the screen's to cut.
	const page: Element[] = [document.documentElement, document.body];
	let cut = 0;
	const walk = (el: Element, moves: boolean) => {
		if (el === skip || (only && !only.has(el))) return;
		const box = el.getBoundingClientRect();
		const inside = meets(box, reach);
		// Out of reach and with no elements in it: nothing of it is drawn.
		if (!inside && !el.firstElementChild) return;
		const style = getComputedStyle(el);
		if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
			return;
		}
		if (style.position === 'fixed' || style.position === 'sticky') moves = false;
		const note = () => {
			if (made && !moves) made.rigid = false;
		};
		const all =
			box.left <= area.left &&
			box.top <= area.top &&
			box.right >= area.right &&
			box.bottom >= area.bottom;
		const cuts = style.overflow !== 'visible' && !page.includes(el);
		if (cuts) {
			if (!inside) return;
			if (!all) note();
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
				if (!all) note();
			}
			// A gradient with a size of its own is a drawn line, not a fill: left out.
			if (style.backgroundImage.startsWith('linear-gradient') && style.backgroundSize === 'auto') {
				const fill = gradient(ctx, style.backgroundImage, box);
				if (fill) {
					ctx.fillStyle = fill;
					ctx.fillRect(box.left, box.top, box.width, box.height);
					note();
					if (made && style.backgroundAttachment === 'fixed') made.rigid = false;
				}
			}
			if (el instanceof HTMLImageElement) {
				picture(ctx, el, box);
				note();
			} else if (el instanceof HTMLCanvasElement && el.width && readable(el)) {
				ctx.drawImage(el, box.left, box.top, box.width, box.height);
				note();
			}
		}
		for (const child of el.childNodes) {
			if (child.nodeType === Node.TEXT_NODE) {
				if (inside && style.color && !transparent(style.color)) {
					if (words(ctx, child as Text, style, reach)) note();
				}
			} else if (child instanceof Element) walk(child, moves || el === made?.scroller);
		}
		if (cuts) {
			ctx.restore();
			cut--;
		}
	};
	try {
		for (const root of roots) {
			// A root within what scrolls moves with it, as all does with the document.
			const scroller = made?.scroller;
			walk(root, !scroller || (root !== scroller && scroller.contains(root)));
		}
	} finally {
		while (cut-- > 0) ctx.restore();
	}
}

/** Mean brightness (0 to 255, as the screen encodes it) of a box in the canvas's own pixels. */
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

/**
 * The mean brightness of any band of a canvas, between `x` and `x + width`:
 * `(top, height)`, in the canvas's own pixels, answers as `brightness` does.
 */
export function bands(ctx: Context2D, x: number, width: number) {
	const rows = ctx.canvas.height;
	const wide = Math.max(1, Math.min(width, ctx.canvas.width - x));
	const { data } = ctx.getImageData(x, 0, wide, rows);
	const sums = new Float64Array(rows + 1);
	const counts = new Uint32Array(rows + 1);
	for (let row = 0; row < rows; row++) {
		let sum = 0;
		let count = 0;
		// Every seventh pixel, not the same ones in each row.
		for (let at = (row * 3) % 7; at < wide; at += 7) {
			const p = (row * wide + at) * 4;
			sum += 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
			count++;
		}
		sums[row + 1] = sums[row] + sum;
		counts[row + 1] = counts[row] + count;
	}
	return (top: number, height: number) => {
		const from = Math.min(rows, Math.max(0, Math.round(top)));
		const to = Math.min(rows, Math.max(from, Math.round(top + height)));
		const count = counts[to] - counts[from];
		return count ? (sums[to] - sums[from]) / count : 0;
	};
}
