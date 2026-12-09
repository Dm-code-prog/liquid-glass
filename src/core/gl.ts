/**
 * WebGL as glass needs it: one rectangle over the whole canvas, drawn by a
 * fragment shader. It asks nothing of the page, so it works in a worker too.
 */
import { VERTEX } from './glsl.ts';

export type Picture = ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData;

export type Surface = ReturnType<typeof createSurface>;
export type Program = ReturnType<Surface['link']>;

/** Throws where there is no WebGL: a component then shows itself plainly. */
export function createSurface(canvas: HTMLCanvasElement | OffscreenCanvas) {
	const context = canvas.getContext('webgl', {
		alpha: true,
		premultipliedAlpha: true,
		antialias: false,
		depth: false,
		stencil: false,
		preserveDrawingBuffer: false
	});
	if (!context) throw new Error('WebGL is not available');
	const gl: WebGLRenderingContext = context;

	const compile = (type: number, source: string) => {
		const shader = gl.createShader(type)!;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
			throw new Error(gl.getShaderInfoLog(shader) ?? 'The shader did not compile');
		}
		return shader;
	};

	function link(fragment: string) {
		const program = gl.createProgram();
		gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
		gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
		gl.bindAttribLocation(program, 0, 'aCorner');
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
			throw new Error(gl.getProgramInfoLog(program) ?? 'The shader did not link');
		}
		const places = new Map<string, WebGLUniformLocation | null>();
		const at = (name: string) => {
			let place = places.get(name);
			if (place === undefined) places.set(name, (place = gl.getUniformLocation(program, name)));
			return place;
		};
		return {
			use: () => gl.useProgram(program),
			set(name: string, ...values: number[]) {
				const place = at(name);
				if (values.length === 1) gl.uniform1f(place, values[0]);
				else if (values.length === 2) gl.uniform2f(place, values[0], values[1]);
				else if (values.length === 3) gl.uniform3f(place, values[0], values[1], values[2]);
				else gl.uniform4f(place, values[0], values[1], values[2], values[3]);
			},
			/** Sets an array of `vec3`, given as one run of numbers. */
			setEach(name: string, values: Float32Array | readonly number[]) {
				gl.uniform3fv(at(`${name}[0]`), values);
			},
			bind(name: string, unit: number, texture: WebGLTexture) {
				gl.activeTexture(gl.TEXTURE0 + unit);
				gl.bindTexture(gl.TEXTURE_2D, texture);
				gl.uniform1i(at(name), unit);
			}
		};
	}

	function texture() {
		const made = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, made);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		return made;
	}

	function upload(into: WebGLTexture, picture: Picture) {
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, into);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture as ImageBitmap);
	}

	function clear(into: WebGLTexture, width: number, height: number) {
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, into);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
	}

	/** Draws the rectangle with the program in use: into `target`, or onto the canvas. */
	function fill(width: number, height: number, target: WebGLFramebuffer | null = null) {
		gl.bindFramebuffer(gl.FRAMEBUFFER, target);
		gl.viewport(0, 0, width, height);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	}

	const corners = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, corners);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	// Colours are kept multiplied by their alpha, as the canvas takes them.
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
	gl.disable(gl.BLEND);
	gl.disable(gl.DEPTH_TEST);

	const pixel = new Uint8Array(4);
	/** For timing: reading a pixel back is what makes a browser wait for the drawing. */
	function finish() {
		gl.finish();
		gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
	}

	return {
		gl,
		link,
		texture,
		upload,
		clear,
		fill,
		finish,
		/** The browser has taken the graphics away: everything must be made again. */
		get lost() {
			return gl.isContextLost();
		},
		/** Gives the graphics back to the browser, which has only so many: the surface is done with. */
		release() {
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		}
	};
}
