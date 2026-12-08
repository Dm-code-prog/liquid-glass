/** What the two components' pages share: the tabs, and a watch on every canvas a bar makes. */
import type { Tab } from '../src/index.ts';
import { laid } from './ready.ts';

/** The tests wait for this. */
export const ready = () => void laid();

export const NAMES = ['Home', 'Search', 'Saved', 'Profile'];
export const tabsOf = (names: readonly string[]): Tab[] =>
	names.map((label, index) => ({
		label,
		icon: `./icons/${['home', 'search', 'heart', 'person'][index]}.svg`
	}));

/** Every canvas made on the page: one, unless a bar was made again. */
export const made: HTMLCanvasElement[] = [];
new MutationObserver((changes) => {
	for (const change of changes) {
		for (const node of change.addedNodes) {
			if (node instanceof HTMLCanvasElement) made.push(node);
		}
	}
}).observe(document.body, { childList: true, subtree: true });
