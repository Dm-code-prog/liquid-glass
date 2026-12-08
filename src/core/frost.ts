/**
 * Frosted glass: a picture blurred (a Gaussian, across and then down) into
 * a texture of its own. The blur is made once for each picture, not on
 * every frame.
 */
import type { Surface } from './gl.ts';

const BLUR = `
precision highp float;
uniform sampler2D uSource;
uniform vec2 uSize;
uniform vec2 uStep;   // one texel along the way of this pass
uniform float uSigma; // in texels
void main() {
	vec2 uv = gl_FragCoord.xy / uSize;
	vec4 sum = texture2D(uSource, uv);
	float weight = 1.0;
	for (int i = 1; i <= 12; i++) {
		float x = float(i);
		float w = exp(-0.5 * x * x / (uSigma * uSigma));
		sum += (texture2D(uSource, uv + uStep * x) + texture2D(uSource, uv - uStep * x)) * w;
		weight += 2.0 * w;
	}
	gl_FragColor = sum / weight;
}`;

export type Frost = ReturnType<typeof createFrost>;

export function createFrost(surface: Surface) {
	const { gl } = surface;
	const blur = surface.link(BLUR);
	// Two textures to blur through: across into the first, down into the second.
	const passes = [0, 1].map(() => ({ texture: surface.texture(), buffer: gl.createFramebuffer() }));
	let size = { width: 0, height: 0 };

	return {
		/** The blurred picture. */
		texture: passes[1].texture,
		/**
		 * Blurs `source` by `sigma` texels into a texture `width` by
		 * `height`. The first pass also brings the picture down to that size.
		 */
		blur(source: WebGLTexture, width: number, height: number, sigma: number) {
			const w = Math.max(1, Math.round(width));
			const h = Math.max(1, Math.round(height));
			if (size.width !== w || size.height !== h) {
				size = { width: w, height: h };
				for (const pass of passes) {
					surface.clear(pass.texture, w, h);
					gl.bindFramebuffer(gl.FRAMEBUFFER, pass.buffer);
					gl.framebufferTexture2D(
						gl.FRAMEBUFFER,
						gl.COLOR_ATTACHMENT0,
						gl.TEXTURE_2D,
						pass.texture,
						0
					);
				}
			}
			blur.use();
			blur.set('uSize', w, h);
			blur.set('uSigma', sigma);
			blur.bind('uSource', 0, source);
			blur.set('uStep', 1 / w, 0);
			surface.fill(w, h, passes[0].buffer);
			blur.bind('uSource', 0, passes[0].texture);
			blur.set('uStep', 0, 1 / h);
			surface.fill(w, h, passes[1].buffer);
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		}
	};
}
