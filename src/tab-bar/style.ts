/**
 * Where the bar is put is a suggestion: those rules are in `:where()`, so any rule of the
 * page's wins. Inside the bar, the rules outweigh a page's own for its links and buttons.
 */
import { ITEM } from './items.ts';
import { BAR } from './metrics.ts';

const { height, margin } = BAR;
const { symbol } = ITEM;
/** What a bar of few tabs leaves on each side of itself, in the middle of the screen. */
const beside = '(100% - var(--liquid-glass-width, 100%)) / 2';
/** Apple's bar starts on a whole point: this is what its left side gets more than its right. */
const whole = `(round(up, ${beside}, 1px) - ${beside})`;

export const STYLE = `
/* Apple's bar is ${margin} points from the screen's sides and its foot: on an
   iPhone that is 13 into the strip the screen keeps for the home bar. With
   up to three tabs it is only as wide as they need, in the middle. */
:where(.liquid-glass-tab-bar) {
	position: fixed;
	inset: auto ${margin}px
		var(--liquid-glass-bottom, max(${margin}px, env(safe-area-inset-bottom) - 13px));
	width: var(--liquid-glass-width, auto);
	max-width: 26rem;
	margin: 0 auto;
}

@supports (left: round(up, 1px, 1px)) {
	:where(.liquid-glass-tab-bar) {
		left: calc(${margin}px + ${whole});
		right: calc(${margin}px - ${whole});
	}
}

.liquid-glass-tab-bar {
	box-sizing: border-box;
	/* The tabs are drawn for this height and no other. */
	height: ${height}px;
	padding: 0 9px;
	/* The first tab is on the left, as it is drawn, whichever way the page's language runs. */
	direction: ltr;
	display: grid;
	grid-auto-flow: column;
	grid-auto-columns: 1fr;
	border-radius: ${height / 2}px;
	-webkit-user-select: none;
	user-select: none;
	/* The bar answers every touch itself: a finger on it moves the lens. */
	touch-action: none;
	-webkit-touch-callout: none;
	-webkit-tap-highlight-color: transparent;
}

/* The tabs are read aloud and reached by keyboard; the glass over them is what is seen. */
.liquid-glass-tab-bar > .liquid-glass-tab {
	position: relative;
	display: grid;
	place-items: end center;
	box-sizing: border-box;
	min-width: 0;
	margin: 0;
	border: 0;
	border-radius: 27px;
	padding: 0 0 7px;
	background: none;
	color: transparent;
	font: 500 10px/12px system-ui, -apple-system, sans-serif;
	text-decoration: none;
	cursor: pointer;
	touch-action: none;
	-webkit-touch-callout: none;
	-webkit-user-drag: none;
}

.liquid-glass-tab-bar > .liquid-glass-tab > span {
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.liquid-glass-tab-bar > .liquid-glass-tab:focus-visible {
	outline: 2px solid var(--liquid-glass-ink, CanvasText);
	outline-offset: -6px;
}

.liquid-glass-tab-bar[data-liquid-glass='on'] > .liquid-glass-tab {
	position: absolute;
	top: 0;
	left: var(--liquid-glass-tab-x);
	width: var(--liquid-glass-tab-width);
	height: 100%;
	/* Where a system puts its own colours on every page, the names stay
	   the canvas's to draw: they are not to show twice. */
	forced-color-adjust: none;
}

/* Without glass: a plain bar in the page's own colours. */
.liquid-glass-tab-bar[data-liquid-glass='off'] {
	background: var(--liquid-glass-plain, Canvas);
	box-shadow:
		inset 0 0 0 1px var(--liquid-glass-plain-selected, rgb(128 128 128 / 0.24)),
		0 8px 28px rgb(0 0 0 / 0.16);
}

.liquid-glass-tab-bar[data-liquid-glass='off'] > .liquid-glass-tab {
	margin: 4px 0;
	padding-bottom: 3px;
	color: CanvasText;
}

.liquid-glass-tab-bar[data-liquid-glass='off'] > .liquid-glass-tab[aria-current] {
	background: var(--liquid-glass-plain-selected, rgb(128 128 128 / 0.24));
}

.liquid-glass-tab-bar[data-liquid-glass='off'] > .liquid-glass-tab::before {
	content: '';
	position: absolute;
	top: 5px;
	left: calc(50% - ${symbol.width / 2}px);
	width: ${symbol.width}px;
	height: ${symbol.height}px;
	background: currentColor;
	-webkit-mask: var(--liquid-glass-tab-icon) center / contain no-repeat;
	mask: var(--liquid-glass-tab-icon) center / contain no-repeat;
}
`;
