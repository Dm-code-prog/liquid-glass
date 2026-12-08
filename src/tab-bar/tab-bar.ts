/**
 * The tab bar: Apple's Liquid Glass tab bar (iOS 26), for the web.
 *
 * `createTabBar` makes an element the bar. It puts the tabs in it as links
 * (or buttons), which are what a keyboard reaches and a screen reader
 * reads, and lays the glass over them (`glass.ts`): one canvas, on which
 * everything seen is drawn. Where glass cannot be drawn the links show as
 * a plain bar (`style.ts`).
 *
 * This is the whole of the bar for any page; the Svelte and React
 * components only hand their properties to it.
 */
import { transparent } from '../core/colour.ts';
import { adopt } from '../core/style.ts';
import { createGlass, type Glass } from './glass.ts';
import type { Icon, Item } from './items.ts';
import type { Button } from './layout.ts';
import type { Variant } from './metrics.ts';
import { TABS_MOST } from './shader.ts';
import { STYLE } from './style.ts';

export type { Icon };

export type Tab = {
	/** The tab's name, under its icon. */
	label: string;
	/** The tab's icon: a picture's address, or that and how it is centred (`Icon`). */
	icon: string | Icon;
	/**
	 * The tab's page. With it the tab is a link, which can be opened in a
	 * new window and is known to a browser as a place; without it, a button.
	 */
	href?: string;
};

export type TabBarOptions = {
	/** The tabs, in order: one to six of them (any more are left out). */
	tabs: readonly Tab[];
	/** The tab whose page is showing: a place in `tabs`. The first, when not given. */
	selected?: number;
	/**
	 * A tab was chosen, by a finger, a click or the keyboard: show its page.
	 * Without this the bar goes to the tab's `href` itself, as a link does.
	 */
	onSelect?: (index: number) => void;
	/** The selected tab was chosen again: an iOS app takes its page back to the top. */
	onReselect?: (index: number) => void;
	/**
	 * For pages that slide from one to the next under a finger: where the
	 * slide is, in tabs (1.5 is half way from the second page to the
	 * third). The selection keeps to it at once, as Apple's does.
	 */
	position?: number;
	/** The selected tab's colour: any CSS colour, `var(--accent)` too. Apple's blue, when not given. */
	tint?: string;
	/**
	 * Dark glass or light. The glass still turns by what is behind it, as
	 * Apple's does: this says which it is in doubt. `auto` (when not given)
	 * follows the device.
	 */
	scheme?: Scheme;
	/**
	 * What lies under the bar, for the glass to bend: an element, several,
	 * or a function that finds them. The whole page, when not given: on a
	 * large page, name the part that can come under the bar.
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
	 * Changes any of the options: only what has changed is done again. An
	 * option given as `undefined` goes back to what it is when not given;
	 * `tabs` and `selected` stay as they are.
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
 * For this package's own components: `told` hears of every tab chosen on
 * the bar, whether or not the page asked to (`onSelect`).
 * @internal
 */
export const onChoice = (bar: TabBar, told: (index: number) => void) => choices.set(bar, told);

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
	/** The tab that is marked as the page showing. */
	let selected = -1;
	/** Where the glass was last told the selection is, in tabs. */
	let placed = 0;

	/** The tabs the bar has room for. */
	const tabs = () => current.tabs.slice(0, TABS_MOST);
	const last = () => Math.max(0, tabs().length - 1);
	/** A number that is one, or `otherwise`. */
	const real = (value: number | undefined, otherwise: number) =>
		Number.isFinite(value) ? (value as number) : otherwise;
	const wanted = () => Math.min(last(), Math.max(0, Math.round(real(current.selected, 0))));
	const items = (): Item[] => tabs().map((tab) => ({ label: tab.label, icon: iconOf(tab) }));
	/** The tint asked for, where it is a colour; Apple's blue where it is not. */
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

	/** The page's own colour, for where nothing is drawn on it. */
	function ground() {
		for (const element of [document.body, document.documentElement]) {
			const colour = getComputedStyle(element).backgroundColor;
			if (!transparent(colour)) return colour;
		}
		return scheme() === 'dark' ? '#000' : '#fff';
	}

	/** Makes the links the tabs are: kept where they can be, so the one in focus stays in focus. */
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
	}

	/** Says which tab's page is showing. */
	function mark() {
		const index = wanted();
		if (index === selected) return;
		selected = index;
		links.forEach((link, at) => {
			if (at === index) link.setAttribute('aria-current', 'page');
			else link.removeAttribute('aria-current');
		});
	}

	/** Lays each link where the glass draws its tab. */
	function lay(buttons: readonly Button[]) {
		buttons.forEach((button, index) => {
			links[index]?.style.setProperty('--liquid-glass-tab-x', `${button.x}px`);
			links[index]?.style.setProperty('--liquid-glass-tab-width', `${button.width}px`);
		});
	}

	/** Tells the glass where the selection is, when that has changed. */
	function follow() {
		mark();
		const sliding = Number.isFinite(current.position);
		const to = real(current.position, selected);
		if (to === placed) return;
		placed = to;
		// A slide is kept to at once; a tab chosen from outside is flown to.
		glass.follow(to, !sliding);
	}

	/** Whether choosing this tab follows its link: the page has not asked to show its pages itself. */
	const linked = (index: number) => !current.onSelect && links[index] instanceof HTMLAnchorElement;

	/** The bar is clicking a tab's link for it: that click is the browser's to follow. */
	let following = false;
	/**
	 * A tab was chosen: the page is told, and where it does not ask to be,
	 * the tab's link is followed (unless the click that chose it is doing
	 * that already: `followed`).
	 */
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
		// A click that asks for a new tab or window gets one.
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		// A finger on the glass has chosen already, and its click only follows
		// it. A click that is no pointer's (the keyboard's, a screen reader's)
		// counts none (`detail`), and is always its own.
		const echo = event.detail !== 0 && glass.handled;
		// This click is left to follow the link when that is how the tab's page is shown.
		const follows = !echo && index !== selected && linked(index);
		if (!follows) event.preventDefault();
		if (!echo) choose(index, follows);
	}

	const turned = () => glass.setLook(scheme(), tint());

	// A component of this package writes the class itself: then it is not this bar's to take away.
	const classed = host.classList.contains('liquid-glass-tab-bar');
	host.classList.add('liquid-glass-tab-bar');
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
			// A bar is never without its tabs, and its selection is not lost by not being given.
			current.tabs ??= before.tabs;
			current.selected ??= before.selected;
			if (!same(before.tabs, current.tabs)) {
				render();
				glass.setTabs(items());
			}
			if (current.tint !== before.tint || current.scheme !== before.scheme) turned();
			if (current.backdrop !== before.backdrop) glass.watch();
			follow();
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
		}
	};
	glasses.set(bar, glass);
	return bar;
}
