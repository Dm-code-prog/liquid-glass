/**
 * The tab bar's shader: Apple's Liquid Glass tab bar, drawn pixel by pixel.
 *
 * Everything is worked out in points, in the bar's own space (the
 * "platter": it swells a little under a finger, about its middle). Each
 * pixel asks, in this order:
 *
 * 1. Is it under the lens (the selection: a flat capsule at rest, a lens of
 *    glass when lifted)? Then it shows the bar *through* the lens: the glass
 *    behind it sampled a little outward, and the tabs in the tint, a little
 *    enlarged, sampled inward so the rim mirrors and squeezes them, and
 *    there spread into a spectrum.
 * 2. Is it on the bar? Then it is the bar's glass (the page behind, blurred,
 *    bent at the rim and toned as Apple tones it) with the tabs in white or
 *    black over it.
 * 3. Otherwise it is clear, but for the bar's shadow.
 *
 * The numbers are measured on Apple's own bar (iOS 26.5, iPhone 17 Pro):
 * see `metrics.ts` and `tests/README.md`. The shapes are the core's
 * (`core/glsl.ts`).
 */
import { BLURRED, LUMA, SHAPES } from '../core/glsl.ts';

/** The shader takes this many tabs at most. */
export const TABS_MOST = 6;

export const FRAGMENT = `
precision highp float;
const int TABS = ${TABS_MOST};

uniform vec2 uRes;
uniform float uDpr;
uniform vec4 uBar;       // x, y, width, height of the bar at rest
uniform vec3 uPlatter;   // scale, shift x, shift y
uniform vec4 uLens;      // centre x, centre y, half width, half height
uniform float uLift;     // 0 a flat capsule, 1 a lens
uniform float uLensOn;   // the lens's lit rim, 0 to 1
uniform float uFill;     // how filled the resting capsule is
uniform vec4 uGlow;      // the light under a finger: its middle x, its half sizes, its strength
uniform vec3 uTabs[TABS]; // each tab: its middle, and where its part of the bar starts and ends, from the bar's left
uniform float uCount;

uniform sampler2D uPage;   // the page behind, as it is
uniform sampler2D uFrost;  // the same, blurred
uniform vec4 uPageRect;    // the part of the stage those two cover
uniform sampler2D uItems;  // the tabs' symbols and names: ink in the alpha, 0..1
uniform sampler2D uItemsSelected; // the same as the selected tab is drawn
uniform sampler2D uItemsLarger; // and that drawn finer, for the lifted lens
uniform float uHasPage;

// How the glass looks, which changes with what is behind it.
uniform vec3 uAdd;        // light the glass adds
uniform float uGain;      // how much of the page's light comes through
uniform float uChroma;    // and how much of its colour
uniform vec3 uInk;        // the tabs' colour, and how solid
uniform float uInkAlpha;
uniform vec3 uTint;       // the selected tab's colour
uniform float uTintBias;  // 0 on dark glass, -0.5 on light
uniform vec3 uPill;       // the resting capsule: the glass's grey * x + y, its colour * z
uniform vec3 uRim;        // the lit edge: its light, how much of the glass's own it adds, how coloured it is
uniform vec3 uShadow;     // the bar's shadow: at its darkest, its blur, how far down

// The optics (points).
uniform vec3 uBarWarp;      // the bar's rim: how deep it bends, how far at the edge, how it falls off
uniform vec4 uLensContent;  // the lens over the tabs: the bevel's depth, the amount, how far short of upright the bevel is at the rim, which way it bends
uniform vec4 uLensBackdrop; // the lens over what is behind: how far out it looks, to what depth fully, where that ends, its box's corner
uniform vec3 uLensChroma;   // the tabs' colours apart: a step at the rim, the depth where they come together, how far up for a point out
uniform vec3 uSpectrum[13]; // the share of red, green and blue each step gives
uniform float uLensHue;     // how much of the colour under it the lens's lit rim takes
uniform float uMagnify;     // the tabs under a lifted lens
uniform vec4 uLensLight;    // the lifted lens's rim: lit along the light, how far in, lit all round; and how dim the page is through it
uniform vec4 uLensGlint;    // the rim above and below: its colour, and how much brighter it is there
uniform float uLensBend;    // 0 bends along the capsule's way out, 1 along its oval's
uniform vec4 uLensFan;      // the spectrum: its strength at the rim, how deep it fades, the step between colours, how much red and blue part across
uniform vec4 uLensRing;     // the outer ring: how wide above and below, how far apart the colours end, how far inside it looks, how wide at the ends
uniform vec2 uPress;        // what a finger on the bar adds to its glass: light, and the page's colour
uniform vec2 uLensShade;    // the lifted lens's shadow on the glass round it: how dark at the rim, how far it reaches
uniform vec4 uVeil;         // the lens's veil of light: its grey, how strong deep inside, at the rim, just outside
uniform vec3 uVeilReach;    // how deep the inside reaches, how far the outside, and how fast that dies

${LUMA}
${SHAPES}
${BLURRED}

// How far in the tabs under the lens are seen: as glass with a round bevel
// bends light, by its slope, which is nearly upright at the very rim.
float slope(float depth) {
	float t = clamp(1.0 - depth / uLensContent.x, 0.0, 1.0);
	return uLensContent.y * t / sqrt(1.0 + uLensContent.z - t * t);
}

vec2 toScreen(vec2 q) {
	vec2 middle = uBar.xy + uBar.zw * 0.5;
	return middle + (q - middle) * uPlatter.x + uPlatter.yz;
}

vec2 toPlatter(vec2 p) {
	vec2 middle = uBar.xy + uBar.zw * 0.5;
	return middle + (p - uPlatter.yz - middle) / uPlatter.x;
}

vec2 pageUv(vec2 p) {
	return (p - uPageRect.xy) / uPageRect.zw;
}

vec3 page(vec2 p) {
	return texture2D(uPage, clamp(pageUv(p), 0.0, 1.0)).rgb;
}

// Apple lights a rim from the upper left and the lower right: brightest
// where the edge faces along that line, dark where it faces across it.
float lit(vec2 way) {
	return abs(way.x + way.y);
}

// The bar's glass at a point of the platter.
vec3 glass(vec2 q) {
	vec2 halves = uBar.zw * 0.5;
	vec2 local = q - (uBar.xy + halves);
	vec3 edge = shape(local, halves);
	float depth = -edge.x;
	// The rim bends the page: at the very edge it shows what lies well inside.
	float fall = pow(clamp(1.0 - depth / uBarWarp.x, 0.0, 1.0), uBarWarp.z);
	vec2 bent = q + edge.yz * fall * uBarWarp.y;
	vec3 behind = texture2D(uFrost, clamp(pageUv(toScreen(bent)), 0.0, 1.0)).rgb;
	float luma = dot(behind, LUMA);
	vec3 colour = clamp(uAdd + uGain * luma + (uChroma + uPress.y) * (behind - luma) + uPress.x, 0.0, 1.0);
	// The lit edge: a hairline a point wide, brightest at the very edge.
	float line = step(0.0, depth) * step(depth, 1.0) * (1.0 - 0.709 * depth);
	float most = max(colour.r, max(colour.g, colour.b));
	vec3 white = max(vec3(0.0), uRim.x + uRim.y * colour);
	vec3 tinted = max(0.0, uRim.x + uRim.y * most) * colour / max(most, 0.004);
	colour += line * lit(edge.yz) * mix(white, tinted, uRim.z);
	return colour;
}

// How much of the lifted lens's veil lies over a point: away is how far
// outside the lens it is (negative inside).
float veil(float away) {
	if (away < 0.0) return mix(uVeil.z, uVeil.y, smoothstep(0.0, uVeilReach.x, -away));
	return uVeil.w * exp(-pow(away / uVeilReach.y, uVeilReach.z));
}

// How far a point is outside the light a finger puts in the glass (inside, less than nothing).
float glowEdge(vec2 q) {
	return capsule(q - vec2(uGlow.x, uBar.y + uBar.w * 0.5), uGlow.yz);
}

// The platter with nothing on it: glass on the bar, the page beside it.
vec3 bare(vec2 q) {
	vec2 halves = uBar.zw * 0.5;
	float edge = shape(q - (uBar.xy + halves), halves).x;
	float on = clamp(0.5 - edge * uDpr * uPlatter.x, 0.0, 1.0);
	vec3 colour = uHasPage > 0.5 ? page(toScreen(q)) : vec3(0.0);
	if (on > 0.0) colour = mix(colour, glass(q), on);
	return colour;
}

// What a lifted lens has behind it at a point: the bar's glass, or beside
// the bar the page, a little dimmed. The fourth number says which: 1 glass.
vec4 through(vec2 q) {
	vec2 halves = uBar.zw * 0.5;
	float edge = shape(q - (uBar.xy + halves), halves).x;
	float on = clamp(0.5 - edge * uDpr * uPlatter.x, 0.0, 1.0);
	vec3 colour = (uHasPage > 0.5 ? page(toScreen(q)) : vec3(0.0)) * uLensLight.w;
	if (on > 0.0) colour = mix(colour, glass(q), on);
	return vec4(colour, on);
}

// How much ink the tabs put on a point of the platter: as on the bar
// (chosen 0) or as under the selection (1), where under the lifted lens
// each tab is enlarged about its own middle.
float ink(vec2 q, float magnify, float chosen) {
	vec2 local = q - uBar.xy;
	if (magnify != 1.0) {
		// The tab whose part of the bar this is.
		vec3 tab = uTabs[0];
		for (int i = 1; i < TABS; i++) {
			if (float(i) < uCount && local.x >= uTabs[i].y) tab = uTabs[i];
		}
		vec2 middle = vec2(tab.x, uBar.w * 0.5);
		local = middle + (local - middle) / magnify;
		// A tab's ink stays in its own part.
		if (local.x < tab.y || local.x > tab.z) return 0.0;
	}
	vec2 uv = local / uBar.zw;
	if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
	if (chosen < 0.5) return texture2D(uItems, uv).a;
	return magnify != 1.0 ? texture2D(uItemsLarger, uv).a : texture2D(uItemsSelected, uv).a;
}

vec3 selected(vec3 under) {
	return clamp(uTint + 0.5 * under + uTintBias, 0.0, 1.0);
}

void main() {
	vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
	vec2 q = toPlatter(p);
	float px = uDpr * uPlatter.x;

	vec2 barHalves = uBar.zw * 0.5;
	vec2 barLocal = q - (uBar.xy + barHalves);
	float barEdge = shape(barLocal, barHalves).x;
	float onBar = clamp(0.5 - barEdge * px, 0.0, 1.0);

	vec2 lensLocal = q - uLens.xy;
	vec3 lensShape = shape(lensLocal, uLens.zw);
	float onLens = clamp(0.5 - lensShape.x * px, 0.0, 1.0);

	// The colour is kept multiplied by the alpha, as the canvas takes it:
	// the shadow is black, so it adds alpha alone, and what lies over it
	// (the bar, the lens) is mixed in by how much of the pixel it covers.
	vec3 colour = vec3(0.0);
	float alpha = 0.0;

	// The bar's shadow: its own shape, blurred and a little lower.
	float shade = capsule(barLocal - vec2(0.0, uShadow.z), barHalves);
	alpha = uShadow.x * (1.0 - blurred(shade / uShadow.y));

	if (onBar > 0.0) {
		vec3 bar = glass(q);
		float away = max(lensShape.x, 0.0);
		bar = mix(bar, vec3(uVeil.x), veil(glowEdge(q)) * uGlow.w);
		bar *= 1.0 - uLensShade.x * exp(-away / uLensShade.y) * uLift;
		// The tabs' ink keeps the glass's colour: it adds white (or takes
		// light away) by how grey the glass is, not channel by channel.
		bar = clamp(bar + ink(q, 1.0, 0.0) * uInkAlpha * (uInk - dot(bar, LUMA)), 0.0, 1.0);
		colour = mix(colour, bar, onBar);
		alpha = mix(alpha, 1.0, onBar);
	}

	if (onLens > 0.0) {
		float depth = -lensShape.x;
		vec2 way = lensShape.yz;
		// The way the lens bends: between the way out of the capsule and the
		// way out of the oval it holds.
		vec2 oval = normalize(lensLocal / (uLens.zw * uLens.zw) + vec2(1e-6));
		vec2 bend = normalize(mix(way, oval, uLensBend));

		// At rest the lens is a flat capsule on the bar, filled; under a
		// finger the fill goes, and comes back when it has sunk again.
		vec3 flat_ = vec3(0.0);
		if (uLift < 1.0) {
			vec3 under = bare(q);
			under = mix(under, vec3(uVeil.x), veil(glowEdge(q)) * uGlow.w * onBar);
			float grey = dot(under, LUMA);
			flat_ = mix(under, grey * uPill.x + uPill.y + (under - grey) * uPill.z, uFill);
		}

		// Lifted, it is glass: it shows what is behind it from further out,
		// more so toward its rim, and near the rim spreads it into a
		// spectrum along the rim, red to one side and blue to the other.
		vec3 lifted = vec3(0.0);
		if (uLift > 0.0) {
			// How far out depends on how deep in the lens's box a point is,
			// not its capsule: the same all along a straight side.
			vec3 boxed = box(lensLocal, uLens.zw, uLensBackdrop.w);
			vec2 outward = normalize(mix(boxed.yz, oval, uLensBend));
			float out_ = uLensBackdrop.x * (1.0 - smoothstep(uLensBackdrop.y, uLensBackdrop.z, -boxed.x));
			vec2 back = q + outward * out_;
			vec2 along = vec2(outward.y, -outward.x) * uLensFan.z;
			float fan = clamp(uLensFan.x - depth / uLensFan.y, 0.0, 1.3) * step(0.001, out_);
			vec3 seen = vec3(0.0);
			if (fan > 0.0) {
				seen += vec3(0.21, 0.07, 0.0) * through(back - 2.0 * along).rgb;
				seen += vec3(0.32, 0.14, 0.105) * through(back - along).rgb;
				seen += vec3(0.105, 0.14, 0.32) * through(back + along).rgb;
				seen += vec3(0.0, 0.07, 0.21) * through(back + 2.0 * along).rgb;
				seen *= fan;
			}
			// The middle of the spectrum: red is bent a little more, blue less.
			vec3 middle = vec3(1.0) - fan * vec3(0.635, 0.42, 0.635);
			vec2 part = outward * out_ * uLensFan.w;
			vec4 straight = through(back);
			seen += middle * vec3(through(back + part).r, straight.g, through(back - part).b);
			// The outermost ring shows the glass from well inside instead,
			// colour by colour: blue gives way first, red last.
			vec4 inner = through(q - outward * uLensRing.z);
			float within = -capsule(lensLocal, uLens.zw - uLensRing.wx * uLens.z / (uLens.z + 1e-6));
			vec3 ring = smoothstep(-0.3, 0.3, within - vec3(1.0, 0.0, -1.0) * uLensRing.y);
			lifted = mix(inner.rgb, seen, ring);
			// The lens's own veil of light lies on the glass, not on the page.
			lifted = mix(lifted, vec3(uVeil.x), veil(glowEdge(q)) * uGlow.w * mix(inner.a, straight.a, ring.g));
			// It is glass before the capsule's fill has gone, and still glass
			// as the fill comes back.
			float tone = dot(lifted, LUMA);
			lifted = mix(lifted, tone * uPill.x + uPill.y + (lifted - tone) * uPill.z, uFill);
		}
		vec3 lens = mix(flat_, lifted, uLift);

		// The tabs in the tint, seen from further in: the rim mirrors and
		// squeezes them. Red, green and blue are three pictures of them a
		// little apart, each spread thin over a few steps: red further out
		// and up, blue further in and down. A step moves the whole picture,
		// so each is bent by the glass where it is taken from.
		float magnify = 1.0 + (uMagnify - 1.0) * uLift;
		float apart = uLensChroma.x * clamp(1.0 - depth / uLensChroma.y, 0.0, 1.0) * uLift;
		vec3 marks = vec3(0.0);
		if (apart > 0.0) {
			vec2 aim = normalize(mix(way, normalize(lensLocal + vec2(1e-6)), uLensContent.w));
			vec2 pace = (aim + vec2(0.0, -uLensChroma.z)) * apart;
			for (int i = 0; i < 13; i++) {
				vec2 from = lensLocal + float(i - 6) * pace;
				vec3 there = shape(from, uLens.zw);
				if (there.x < 0.0) {
					vec2 inward = normalize(mix(there.yz, normalize(from + vec2(1e-6)), uLensContent.w));
					marks += uSpectrum[i] * ink(uLens.xy + from - inward * slope(-there.x) * uLift, magnify, 1.0);
				}
			}
		} else {
			vec2 inward = normalize(mix(way, normalize(lensLocal + vec2(1e-6)), uLensContent.w));
			marks = vec3(ink(q - inward * slope(depth) * uLift, magnify, 1.0));
		}
		lens = mix(lens, selected(lens), marks);

		// The lit rim of the lifted lens: a hairline of white, half a point in.
		// Above and below it is tinged green, as light spread by a prism is.
		float line = exp(-pow((depth - uLensLight.y) / 0.38, 2.0));
		float upright = way.y * way.y;
		vec3 glint = mix(vec3(1.0), uLensGlint.rgb, upright);
		float lightness = uLensLight.x * lit(way) + uLensLight.z + uLensGlint.a * upright;
		// It takes some of the colour of what is under it: less of the
		// colours that has less of.
		vec3 lacking = max(lens.r, max(lens.g, lens.b)) - lens;
		lens = mix(lens, vec3(1.0) - uLensHue * lacking, uLensOn * line * lightness * glint);

		colour = mix(colour, lens, onLens);
		alpha = mix(alpha, 1.0, onLens);
	}

	gl_FragColor = vec4(colour, alpha);
}`;
