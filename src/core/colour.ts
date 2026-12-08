/** Red, green and blue, each 0 to 1. */
export type Rgb = [red: number, green: number, blue: number];

let scratch: CanvasRenderingContext2D | null | undefined;

/**
 * A colour as numbers. It is given as a computed style writes it
 * (`getComputedStyle(element).color`), which is how any colour a
 * stylesheet takes, `var(--accent)` too, is found out: set it on an
 * element of the page and read it back. Black, where it is no colour.
 */
export function rgb(colour: string): Rgb {
	if (scratch === undefined) {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		scratch = canvas.getContext('2d', { willReadFrequently: true });
	}
	if (!scratch) return [0, 0, 0];
	scratch.fillStyle = '#000';
	scratch.fillStyle = colour;
	scratch.fillRect(0, 0, 1, 1);
	const [red, green, blue] = scratch.getImageData(0, 0, 1, 1).data;
	return [red / 255, green / 255, blue / 255];
}

/** Whether a colour, as a computed style writes it, shows nothing. */
export const transparent = (colour: string) =>
	colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour) || /\/\s*0\)$/.test(colour);
