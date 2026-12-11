/** Where and how wide the button is are suggestions (`:where()`): any rule of the page's wins. */
import { BUTTON } from '../tab-bar/metrics.ts';

const { regular, large, icon, gap, font } = BUTTON;

export const STYLE = `
:where(.liquid-glass-button) {
	position: relative;
	width: var(--liquid-glass-button-width, auto);
}

.liquid-glass-button {
	display: inline-block;
	box-sizing: border-box;
	/* The label is drawn for this height and no other. */
	height: ${regular.height}px;
	margin: 0;
	border: 0;
	border-radius: ${large.height}px;
	padding: 0 ${regular.pad}px;
	background: none;
	color: transparent;
	font: 400 ${font}px/${regular.height}px system-ui, -apple-system, sans-serif;
	white-space: nowrap;
	vertical-align: middle;
	cursor: pointer;
	-webkit-user-select: none;
	user-select: none;
	touch-action: manipulation;
	-webkit-tap-highlight-color: transparent;
}

.liquid-glass-button[data-size='large'] {
	height: ${large.height}px;
	padding: 0 ${large.pad}px;
	line-height: ${large.height}px;
}

.liquid-glass-button:disabled {
	opacity: 0.45;
	cursor: default;
}

.liquid-glass-button:focus-visible {
	outline: 2px solid var(--liquid-glass-ink, CanvasText);
	outline-offset: 2px;
}

/* The name is read aloud; the glass over it is what is seen. */
.liquid-glass-button[data-liquid-glass='on'] {
	forced-color-adjust: none;
}

/* Without glass: a plain button in the page's own colours. */
.liquid-glass-button[data-liquid-glass='off'] {
	background: var(--liquid-glass-plain, Canvas);
	color: CanvasText;
	box-shadow:
		inset 0 0 0 1px var(--liquid-glass-plain-selected, rgb(128 128 128 / 0.24)),
		0 8px 28px rgb(0 0 0 / 0.16);
}

.liquid-glass-button[data-liquid-glass='off'][data-icon]::before {
	content: '';
	display: inline-block;
	width: ${icon}px;
	height: ${icon}px;
	margin-right: ${gap}px;
	vertical-align: -4px;
	background: currentColor;
	-webkit-mask: var(--liquid-glass-button-icon) center / contain no-repeat;
	mask: var(--liquid-glass-button-icon) center / contain no-repeat;
}
`;
