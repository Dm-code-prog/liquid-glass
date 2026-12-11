/**
 * Apple's Liquid Glass button (iOS 26), for the web: a real `<button>`, for the keyboard and
 * screen readers, with the tab bar's own glass drawn over it.
 */
import { transparent } from '../core/colour.ts';
import { adopt } from '../core/style.ts';
import { createGlass } from '../tab-bar/glass.ts';
import { labelWidth, type Icon } from '../tab-bar/items.ts';
import { BUTTON, type Variant } from '../tab-bar/metrics.ts';
import type { Scheme } from '../tab-bar/tab-bar.ts';
import { STYLE } from './style.ts';

export type ButtonOptions = {
	/** The button's name. */
	label: string;
	/** A picture's address (only its alpha is used: the glass gives the colour), before the name. */
	icon?: string | Icon;
	/** The button was pressed: by a finger, a mouse, the keyboard or a screen reader. */
	onClick?: (event: MouseEvent) => void;
	/** Apple's regular button (when not given) or its large one. */
	size?: 'regular' | 'large';
	/** Dark glass or light, in doubt; `auto` (when not given) follows the device. */
	scheme?: Scheme;
	/** What lies under the button, for the glass to bend. When not given, the whole page. */
	backdrop?: Element | readonly Element[] | (() => readonly Element[]);
	/** Draw from a worker where the browser can (when not given, it does). Read once. */
	worker?: boolean;
};

export type Button = {
	/** Changes options: an option given as `undefined` goes back to its default; `label` stays. */
	update(options: Partial<ButtonOptions>): void;
	/** Looks at the page under the button again: for what it cannot see change (a canvas, a video). */
	refresh(): void;
	/** Takes the glass away, and leaves the element as it was. */
	destroy(): void;
};

const glasses = new WeakMap<Button, ReturnType<typeof createGlass>>();
/**
 * For the tests: the glass behind a button.
 * @internal
 */
export const glassOfButton = (button: Button) => glasses.get(button);

/**
 * How wide a button of this name is, as CSS; nothing where there is no page to measure it on.
 * @internal
 */
export function buttonWidth(options: Pick<ButtonOptions, 'label' | 'icon' | 'size'>) {
	if (typeof document === 'undefined') return undefined;
	const { height, pad } = BUTTON[options.size === 'large' ? 'large' : 'regular'];
	const words = labelWidth(options.label, Math.min(devicePixelRatio || 1, 3));
	// A symbol alone is a circle.
	if (!words) return `${height}px`;
	const lead = options.icon ? BUTTON.icon + BUTTON.gap : 0;
	return `${+(2 * pad + lead + words).toFixed(3)}px`;
}

export function createButton(host: HTMLElement, options: ButtonOptions): Button {
	adopt(STYLE);
	const current = { ...options };
	let gone = false;
	const dark = matchMedia('(prefers-color-scheme: dark)');
	const icon = (): Icon | undefined =>
		typeof current.icon === 'string' ? { src: current.icon } : current.icon;
	const scheme = (): Variant => {
		const asked = current.scheme ?? 'auto';
		return asked === 'auto' ? (dark.matches ? 'dark' : 'light') : asked;
	};

	function backdrop(): readonly Element[] {
		const given = current.backdrop;
		if (!given) return [document.documentElement];
		if (typeof given === 'function') return given();
		return given instanceof Element ? [given] : given;
	}

	function ground() {
		for (const element of [document.body, document.documentElement]) {
			const colour = getComputedStyle(element).backgroundColor;
			if (!transparent(colour)) return colour;
		}
		return scheme() === 'dark' ? '#000' : '#fff';
	}

	const classed = host.classList.contains('liquid-glass-button');
	const styled = host.hasAttribute('style');
	const typed = host.hasAttribute('type');
	const name = document.createElement('span');
	host.classList.add('liquid-glass-button');
	if (host instanceof HTMLButtonElement && !typed) host.type = 'button';
	host.append(name);

	function render() {
		name.textContent = current.label;
		if (current.size === 'large') host.dataset.size = 'large';
		else delete host.dataset.size;
		const picture = icon();
		if (picture) {
			const address = new URL(picture.src, document.baseURI).href;
			host.dataset.icon = '';
			host.style.setProperty('--liquid-glass-button-icon', `url(${JSON.stringify(address)})`);
		} else {
			delete host.dataset.icon;
			host.style.removeProperty('--liquid-glass-button-icon');
		}
		const wide = buttonWidth(current);
		if (wide) host.style.setProperty('--liquid-glass-button-width', wide);
	}

	function click(event: MouseEvent) {
		// A click that is no pointer's (the keyboard's, a screen reader's) is shown on the glass too.
		if (event.detail === 0) glass.tap();
		current.onClick?.(event);
	}

	const turned = () => glass.setLook(scheme(), '#fff');

	render();
	const glass = createGlass({
		host,
		tabs: [{ label: current.label, icon: { src: '' } }],
		selected: 0,
		scheme: scheme(),
		tint: '#fff',
		backdrop,
		ground,
		onSelect() {},
		onReselect() {},
		onLayout() {},
		worker: current.worker ?? true,
		button: () => ({ label: current.label, icon: icon() })
	});
	host.addEventListener('click', click);
	dark.addEventListener('change', turned);

	const button: Button = {
		update(next) {
			if (gone) return;
			const before = { ...current };
			Object.assign(current, next);
			current.label ??= before.label;
			const [was, now] = [before.icon, current.icon].map((one) =>
				typeof one === 'string' ? one : `${one?.src}`
			);
			if (current.label !== before.label || was !== now || current.size !== before.size) {
				render();
				glass.setTabs([{ label: current.label, icon: { src: '' } }]);
			}
			if (current.scheme !== before.scheme) turned();
			if (current.backdrop !== before.backdrop) glass.watch();
		},
		refresh: () => glass.repaint(),
		destroy() {
			if (gone) return;
			gone = true;
			glasses.delete(button);
			glass.destroy();
			host.removeEventListener('click', click);
			dark.removeEventListener('change', turned);
			name.remove();
			if (!classed) host.classList.remove('liquid-glass-button');
			if (!typed) host.removeAttribute('type');
			delete host.dataset.size;
			delete host.dataset.icon;
			host.style.removeProperty('--liquid-glass-button-icon');
			host.style.removeProperty('--liquid-glass-button-width');
			if (!styled && host.getAttribute('style') === '') host.removeAttribute('style');
		}
	};
	glasses.set(button, glass);
	return button;
}
