/**
 * Where the tabs are on the bar: UIKit's own rule, read from its view tree
 * (`_UITabButton`) for many sets of names on bars of four widths
 * (`tests/README.md`). A tab's button is as wide as its name needs,
 * so in French and Russian the four are not equal; the resting selection is
 * the selected tab's button.
 */
import { TABS } from './metrics.ts';

/** A tab's button: where it starts, from the bar's left end, and how wide it is. */
export type Button = { x: number; width: number };

/**
 * The buttons of a bar `width` wide for names this wide each (in the
 * plain face, to the next whole pixel).
 */
export function arrange(width: number, names: readonly number[]): Button[] {
	const count = names.length;
	if (!count) return [];
	const span = width - 2 * TABS.edge;
	// One tab has no other to lie over: it is the whole of the bar between its ends.
	if (count === 1) return [{ x: TABS.edge, width: span }];
	/** How much each button lies over the next (less than nothing: how far apart they are). */
	const over = (widths: readonly number[]) =>
		count > 1 ? (widths.reduce((sum, one) => sum + one, 0) - span) / (count - 1) : 0;
	const lay = (widths: readonly number[]) => {
		const lap = over(widths);
		let x = TABS.edge;
		return widths.map((one) => {
			const button = { x, width: one };
			x += one - lap;
			return button;
		});
	};
	const content = names.map((name) => Math.max(name, TABS.least));
	const short = names.every((name) => name <= TABS.least);
	const share = width / count;

	// Equal buttons, while the widest name's would not lie too far over the next.
	const widest = Math.max(...content) + TABS.pad;
	if (over(content.map(() => widest)) <= TABS.most) {
		const each = short ? share + TABS.short : Math.max(widest, share + TABS.equal);
		return lay(content.map(() => each));
	}
	// Each its own width, the same distance over (or from) the next.
	const loose = content.map((one) => one + TABS.pad);
	if (over(loose) <= TABS.near) return lay(loose);
	// Too close: less room round each name, and then only as much as fits.
	const tight = content.map((one) => one + TABS.tight);
	if (over(tight) <= TABS.most) return lay(tight);
	const room =
		(span + TABS.most * (count - 1) - content.reduce((sum, one) => sum + one, 0)) / count;
	return lay(content.map((one) => one + room));
}

/** Each tab's part of the bar: its middle, and where the part starts and ends (half way through what it shares with its neighbour). */
export function parts(buttons: readonly Button[]) {
	const end = (index: number) => buttons[index].x + buttons[index].width;
	return buttons.map((button, index) => {
		const before = index > 0 ? end(index - 1) : null;
		const after = index < buttons.length - 1 ? buttons[index + 1].x : null;
		// An end tab gives up as much at the bar's end as it shares on its other side.
		const lapBefore = before !== null ? before - button.x : after !== null ? end(index) - after : 0;
		const lapAfter = after !== null ? end(index) - after : lapBefore;
		return {
			middle: button.x + button.width / 2,
			from: button.x + lapBefore / 2,
			to: end(index) - lapAfter / 2
		};
	});
}
