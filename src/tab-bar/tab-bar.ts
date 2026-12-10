/**
 * Apple's Liquid Glass tab bar (iOS 26), for the web. The tabs are links or buttons, for the
 * keyboard and screen readers; the glass (`glass.ts`) is one canvas drawn over them.
 */
import { transparent } from '../core/colour.ts';
import { adopt } from '../core/style.ts';
import { createGlass, type Glass } from './glass.ts';
import { measureNames, type Icon, type Item } from './items.ts';
import { hug, type Button } from './layout.ts';
import { BAR, type Variant } from './metrics.ts';
import { TABS_MOST } from './shader.ts';
import { STYLE } from './style.ts';

export type { Icon };

export type Tab = {
	/** The tab's name, under its icon. */
	label: string;
	/** A picture's address, or that and how it is centred (`Icon`). */
	icon: string | Icon;
	/** The tab's page. With it the tab is a link; without it, a button. */
	href?: string;
};

export type TabBarOptions = {
	/** The tabs, in order: one to six of them (any more are left out). */
	tabs: readonly Tab[];
	/** The tab whose page is showing: a place in `tabs`. The first, when not given. */
	selected?: number;
	/** A tab was chosen: show its page. Without this the bar goes to the tab's `href` itself. */
	onSelect?: (index: number) => void;
	/** The selected tab was chosen again: an iOS app takes its page back to the top. */
	onReselect?: (index: number) => void;
	/**
	 * For pages that slide under a finger: where the slide is, in tabs (1.5 is
	 * half way from the second page to the third). The selection keeps to it.
	 */
	position?: number;
	/** The selected tab's colour: any CSS colour, `var(--accent)` too. Apple's blue, when not given. */
	tint?: string;
	/**
	 * Dark glass or light, in doubt: the glass still turns by what is behind it, as Apple's
	 * does. `auto` (when not given) follows the device.
	 */
	scheme?: Scheme;
	/**
	 * How far the bar is from the screen's foot: a number of points, or any CSS length
	 * (`'2rem'`). Apple's 21 points, when not given.
	 */
	bottom?: number | string;
	/**
	 * What lies under the bar, for the glass to bend: an element, several, or a function that
	 * finds them. When not given, the whole page: on a large page, name the part under the bar.
	 */
	backdrop?: Element | readonly Element[] | (() => readonly Element[]);
	/**
	 * Draw from a worker where the browser can (when not given, it does):
	 * frames then do not wait for the page. Read once, when the bar is made.
	 */
	worker?: boolean;
};

export type Scheme = 'auto' | 'light' | 'dark';

export type TabBar = {
	/**
	 * Changes options: only what has changed is done again. An option given as `undefined`
	 * goes back to its default; `tabs` and `selected` stay as they are.
	 */
	update(options: Partial<TabBarOptions>): void;
	/**
	 * Looks at the page under the bar again. The bar sees the page scroll,
	 * resize and change; it cannot see a canvas or a video being drawn.
	 */
	refresh(): void;
	/** Takes the bar away, and leaves the element as it was. */
	destroy(): void;
};

/** The blue of Apple's own selected tab. */
const TINT = '#0598fa';

const glasses = new WeakMap<TabBar, Glass>();
/**
 * For the tests and the benchmarks: the glass behind a bar.
 * @internal
 */
export const glassOf = (bar: TabBar) => glasses.get(bar);

const choices = new WeakMap<TabBar, (index: number) => void>();
/**
 * For this package's own components: `told` hears of every tab chosen, `onSelect` or not.
 * @internal
 */
export const onChoice = (bar: TabBar, told: (index: number) => void) => choices.set(bar, told);

/**
 * `bottom` as CSS: nothing, when it is not a length.
 * @internal
 */
export function gapOf(bottom: TabBarOptions['bottom']) {
	if (typeof bottom === 'number') return Number.isFinite(bottom) ? `${bottom}px` : undefined;
	if (!bottom) return undefined;
	// No `CSS` where a page is rendered on a server.
	return typeof CSS === 'undefined' || CSS.supports('bottom', bottom) ? bottom : undefined;
}

/**
 * How wide a bar of these tabs is, as CSS: nothing when it fills the screen, as it does with
 * more than three, or where there is no page to measure the names on.
 * @internal
 */
export function widthOf(tabs: readonly Tab[] | undefined) {
	if (typeof document === 'undefined' || !tabs) return undefined;
	const wide = hug(measureNames(tabs, Math.min(devicePixelRatio || 1, 3)));
	if (wide === undefined) return undefined;
	return `min(${+wide.toFixed(3)}px, 100% - ${2 * BAR.margin}px)`;
}

const iconOf = (tab: Tab): Icon => (typeof tab.icon === 'string' ? { src: tab.icon } : tab.icon);

const same = (a: readonly Tab[], b: readonly Tab[]) =>
	a.length === b.length &&
	a.every((tab, index) => {
		const other = b[index];
		const [icon, others] = [iconOf(tab), iconOf(other)];
		return (
			tab.label === other.label &&
			tab.href === other.href &&
			icon.src === others.src &&
			icon.align === others.align
		);
	});

export function createTabBar(host: HTMLElement, options: TabBarOptions): TabBar {
	adopt(STYLE);
	const current = { ...options };
	let gone = false;
	const dark = matchMedia('(prefers-color-scheme: dark)');
	let links: HTMLElement[] = [];
	let selected = -1;
	/** Where the glass was last told the selection is, in tabs. */
	let placed = 0;

	const tabs = () => current.tabs.slice(0, TABS_MOST);
	const last = () => Math.max(0, tabs().length - 1);
	const real = (value: number | undefined, otherwise: number) =>
		Number.isFinite(value) ? (value as number) : otherwise;
	const wanted = () => Math.min(last(), Math.max(0, Math.round(real(current.selected, 0))));
	const items = (): Item[] => tabs().map((tab) => ({ label: tab.label, icon: iconOf(tab) }));
	const tint = () => {
		const asked = current.tint;
		return asked && CSS.supports('color', asked) ? asked : TINT;
	};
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

	/** Links are kept where they can be, so the one in focus stays in focus. */
	function render() {
		tabs().forEach((tab, index) => {
			const tag = tab.href === undefined ? 'button' : 'a';
			let link = links[index];
			if (link?.localName !== tag) {
				const made = document.createElement(tag);
				made.className = 'liquid-glass-tab';
				made.draggable = false;
				made.append(document.createElement('span'));
				if (link) link.replaceWith(made);
				else host.append(made);
				links[index] = link = made;
			}
			if (link instanceof HTMLAnchorElement) link.href = tab.href!;
			else link.setAttribute('type', 'button');
			link.firstElementChild!.textContent = tab.label;
			const picture = new URL(iconOf(tab).src, document.baseURI).href;
			link.style.setProperty('--liquid-glass-tab-icon', `url(${JSON.stringify(picture)})`);
		});
		links.splice(tabs().length).forEach((link) => link.remove());
		selected = -1;
		mark();
		const wide = widthOf(tabs());
		if (wide) host.style.setProperty('--liquid-glass-width', wide);
		else if (host.style.getPropertyValue('--liquid-glass-width')) {
			host.style.removeProperty('--liquid-glass-width');
		}
	}

	function mark() {
		const index = wanted();
		if (index === selected) return;
		selected = index;
		links.forEach((link, at) => {
			if (at === index) link.setAttribute('aria-current', 'page');
			else link.removeAttribute('aria-current');
		});
	}

	function lay(buttons: readonly Button[]) {
		buttons.forEach((button, index) => {
			links[index]?.style.setProperty('--liquid-glass-tab-x', `${button.x}px`);
			links[index]?.style.setProperty('--liquid-glass-tab-width', `${button.width}px`);
		});
	}

	/** `slid`: `position` is another than it was. */
	function follow(slid: boolean) {
		mark();
		const sliding = Number.isFinite(current.position);
		// A place that has not moved is where the pages still are: a tab just
		// chosen is not taken back to it while its page is on the way.
		if (sliding && !slid) return;
		const to = real(current.position, selected);
		if (to === placed) return;
		placed = to;
		// A slide is kept to at once; a tab chosen from outside is flown to.
		glass.follow(to, !sliding);
	}

	const linked = (index: number) => !current.onSelect && links[index] instanceof HTMLAnchorElement;

	/** The bar is clicking a tab's link for it: that click is the browser's to follow. */
	let following = false;
	/** `followed`: the click that chose the tab is following its link already. */
	function tell(index: number, followed = false) {
		choices.get(bar)?.(index);
		if (current.onSelect) return current.onSelect(index);
		if (followed || !linked(index)) return;
		following = true;
		try {
			// Clicked, not gone to: a router that takes a page's links takes this one too.
			links[index].click();
		} finally {
			following = false;
		}
	}

	/** A tab chosen without a finger on the glass: a click, the keyboard, a screen reader. */
	function choose(index: number, followed = false) {
		if (index === selected) return current.onReselect?.(index);
		current.selected = placed = index;
		mark();
		glass.follow(index, true);
		tell(index, followed);
	}

	function click(event: MouseEvent) {
		const link = event.target instanceof Element ? event.target.closest('.liquid-glass-tab') : null;
		const index = links.indexOf(link as HTMLElement);
		if (index < 0 || following) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		// A finger on the glass has chosen already, and its click only follows it.
		// A click that is no pointer's (the keyboard's, a screen reader's) has
		// `detail` 0, and is always its own.
		const echo = event.detail !== 0 && glass.handled;
		const follows = !echo && index !== selected && linked(index);
		if (!follows) event.preventDefault();
		if (!echo) choose(index, follows);
	}

	const turned = () => glass.setLook(scheme(), tint());

	const styled = host.hasAttribute('style');
	function seat() {
		const gap = gapOf(current.bottom);
		if (gap) host.style.setProperty('--liquid-glass-bottom', gap);
		else if (host.style.getPropertyValue('--liquid-glass-bottom')) {
			host.style.removeProperty('--liquid-glass-bottom');
		}
	}

	// A component of this package writes the class itself: then it is not this bar's to take away.
	const classed = host.classList.contains('liquid-glass-tab-bar');
	host.classList.add('liquid-glass-tab-bar');
	seat();
	render();
	placed = real(current.position, selected);
	const glass = createGlass({
		host,
		tabs: items(),
		selected: placed,
		scheme: scheme(),
		tint: tint(),
		backdrop,
		ground,
		onSelect(index) {
			current.selected = placed = index;
			mark();
			tell(index);
		},
		onReselect: (index) => current.onReselect?.(index),
		onLayout: lay,
		worker: current.worker ?? true
	});
	host.addEventListener('click', click);
	dark.addEventListener('change', turned);

	const bar: TabBar = {
		update(next) {
			if (gone) return;
			const before = { ...current };
			Object.assign(current, next);
			current.tabs ??= before.tabs;
			current.selected ??= before.selected;
			if (!same(before.tabs, current.tabs)) {
				render();
				glass.setTabs(items());
			}
			if (current.tint !== before.tint || current.scheme !== before.scheme) turned();
			if (current.backdrop !== before.backdrop) glass.watch();
			if (current.bottom !== before.bottom) {
				seat();
				// The bar's own style is not the page's: the glass does not see it change.
				glass.repaint();
			}
			follow(current.position !== before.position);
		},
		refresh: () => glass.repaint(),
		destroy() {
			if (gone) return;
			gone = true;
			glasses.delete(bar);
			choices.delete(bar);
			glass.destroy();
			host.removeEventListener('click', click);
			dark.removeEventListener('change', turned);
			links.forEach((link) => link.remove());
			links = [];
			if (!classed) host.classList.remove('liquid-glass-tab-bar');
			host.style.removeProperty('--liquid-glass-bottom');
			host.style.removeProperty('--liquid-glass-width');
			if (!styled && host.getAttribute('style') === '') host.removeAttribute('style');
		}
	};
	glasses.set(bar, glass);
	return bar;
}
