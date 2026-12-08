/**
 * How the glass looks over what is behind it: Apple's glass is dark or
 * light, and within each it adds more light and lets less of the page
 * through the brighter the page is (`metrics.ts` has the measurements).
 */
import { CHROMA, FLIP, LOOK, SHADOW, TONE, type Variant } from './metrics.ts';

export type Look = {
	add: number;
	gain: number;
	chroma: number;
	ink: [number, number, number];
	inkAlpha: number;
	tintBias: number;
	pill: [number, number, number];
	rim: [number, number, number];
	shadow: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** What the glass adds and lets through over a backdrop of mean brightness `mean` (0..255). */
export function tone(variant: Variant, mean: number): { add: number; gain: number } {
	const rows = TONE[variant];
	if (mean <= rows[0][0]) return { add: rows[0][1], gain: rows[0][2] };
	for (let n = 1; n < rows.length; n++) {
		if (mean <= rows[n][0]) {
			const t = (mean - rows[n - 1][0]) / (rows[n][0] - rows[n - 1][0]);
			return {
				add: lerp(rows[n - 1][1], rows[n][1], t),
				gain: lerp(rows[n - 1][2], rows[n][2], t)
			};
		}
	}
	const last = rows[rows.length - 1];
	return { add: last[1], gain: last[2] };
}

/**
 * Which glass shows over a backdrop, given which shows now: it turns only
 * past the scheme's thresholds, and keeps what it is between them.
 */
export function variantFor(scheme: Variant, mean: number, now: Variant): Variant {
	const { toLight, toDark } = FLIP[scheme];
	if (now === 'dark') return mean >= toLight ? 'light' : 'dark';
	return mean <= toDark ? 'dark' : 'light';
}

/** How dark the bar's shadow is at its darkest, for each glass. */
function shadows(scheme: Variant, mean: number) {
	const [[from, strong], [to, weak]] = SHADOW.light;
	const t = Math.min(1, Math.max(0, (mean - from) / (to - from)));
	const [low, high, share] = SHADOW.pale;
	const pale = scheme === 'light' ? Math.min(1, Math.max(0, (mean - low) / (high - low))) : 0;
	return { dark: SHADOW.dark, light: lerp(strong, weak, t) * lerp(1, share, pale) };
}

/** The look for a backdrop, `light` of the way from dark glass to light. */
export function lookFor(scheme: Variant, mean: number, light: number): Look {
	const d = tone('dark', mean);
	const l = tone('light', mean);
	const mix = (a: number, b: number) => lerp(a, b, light);
	const shadow = shadows(scheme, mean);
	return {
		add: mix(d.add, l.add) / 255,
		gain: mix(d.gain, l.gain),
		chroma: mix(CHROMA.dark[0] + CHROMA.dark[1] * mean, CHROMA.light[0] + CHROMA.light[1] * mean),
		ink: [0, 1, 2].map((n) => mix(LOOK.dark.ink[n], LOOK.light.ink[n]) / 255) as Look['ink'],
		inkAlpha: mix(LOOK.dark.inkAlpha, LOOK.light.inkAlpha),
		tintBias: mix(LOOK.dark.tintBias, LOOK.light.tintBias) / 255,
		pill: [
			mix(LOOK.dark.pill[0], LOOK.light.pill[0]),
			mix(LOOK.dark.pill[1], LOOK.light.pill[1]) / 255,
			mix(LOOK.dark.pill[2], LOOK.light.pill[2])
		],
		rim: [
			mix(LOOK.dark.rim[0], LOOK.light.rim[0]),
			mix(LOOK.dark.rim[1], LOOK.light.rim[1]),
			mix(LOOK.dark.rimTint, LOOK.light.rimTint)
		],
		shadow: mix(shadow.dark, shadow.light)
	};
}
