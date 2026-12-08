/**
 * Pieces of shader every glass is drawn with: the rectangle it is drawn
 * on, the shapes Apple cuts glass to, and the falling off of a blurred
 * edge. Each is GLSL source, put into a component's own shader.
 */

/** One rectangle over the whole canvas: the fragment shader works out every pixel. */
export const VERTEX = `
attribute vec2 aCorner;
void main() {
	gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

/**
 * Shapes, each as how far outside it a point is (negative inside):
 * `capsule` is the plain one; `shape` is Apple's capsule and also gives
 * the way out; `box` is a rectangle with gently rounded corners.
 */
export const SHAPES = `
float capsule(vec2 p, vec2 halves) {
	float r = min(halves.x, halves.y);
	vec2 q = abs(p) - (halves - r);
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Apple's capsule: how far outside it a point is (negative inside), and
// the way out. Its ends are not plain half circles: each eases into the
// long sides (a "continuous" corner), leaving the straight side
// (1 + SMOOTH) radii before the end and joining the circle 45 * SMOOTH
// degrees round it.
const float SMOOTH = 0.72;
vec3 shape(vec2 p, vec2 halves) {
	float r = min(halves.x, halves.y);
	vec2 a = abs(p);
	vec2 q = a - (halves - r);
	float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
	vec2 n = q.x > 0.0 && q.y > 0.0 ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
	// A short capsule has less room to ease in.
	float xi = min(SMOOTH, (halves.x - r) / r);
	if (xi > 0.01) {
		float beta = radians(45.0 * xi);
		float from = halves.x - a.x;        // along the side, from the end
		float leave = (1.0 + xi) * r;       // where the curve leaves the side
		float join = r - r * sin(beta);     // where it joins the circle
		if (from > join && from < leave) {
			// The curve between is a cubic; find where along it this point is.
			float span = leave - join;
			float k = r * tan(beta * 0.5) * cos(beta) / span;
			float at = (leave - from) / span;
			float t = at;
			for (int i = 0; i < 4; i++) {
				float f = (1.0 - k) * (2.0 * t - t * t - t * t * t) + t * t * t - at;
				float df = (1.0 - k) * (2.0 - 2.0 * t - 3.0 * t * t) + 3.0 * t * t;
				t = clamp(t - f / df, 0.0, 1.0);
			}
			float deep = r * (1.0 - cos(beta));
			float slope = 3.0 * deep * t * t /
				(span * ((1.0 - k) * (2.0 - 2.0 * t - 3.0 * t * t) + 3.0 * t * t));
			float level = inversesqrt(1.0 + slope * slope);
			float eased = (deep * t * t * t - (halves.y - a.y)) * level;
			if (eased > sd) {
				sd = eased;
				n = vec2(slope * level, level);
			}
		}
	}
	return vec3(sd, n * sign(p + vec2(1e-6)));
}

// A box with gently rounded corners: how far outside it a point is, and
// the way out, which turns smoothly from one side's to the next.
vec3 box(vec2 p, vec2 halves, float r) {
	vec2 q = abs(p) - (halves - r);
	float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
	float side = clamp(0.5 + (q.x - q.y) / (2.0 * r), 0.0, 1.0);
	vec2 n = q.x > 0.0 && q.y > 0.0 ? normalize(q) : normalize(vec2(side, 1.0 - side));
	return vec3(sd, n * sign(p + vec2(1e-6)));
}`;

/** `blurred(x)`: how much of a blurred edge is left x blurs (sigmas) past it. */
export const BLURRED = `
float blurred(float x) {
	float a = abs(x) * 0.70710678;
	float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
	float erf = 1.0 - 1.0 / (t * t * t * t);
	return 0.5 * (1.0 + sign(x) * erf);
}`;

/** `LUMA`: how much of a colour's brightness is its red, its green and its blue. */
export const LUMA = `
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);`;
