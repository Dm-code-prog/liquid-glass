/**
 * The React component on a page of its own, in strict mode (which makes
 * and unmakes every component once more), its properties held in state
 * the tests change (`wrappers.test.mjs`).
 */
import { createElement, StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { TabBar } from '../src/react/index.ts';
import { made, NAMES, ready, tabsOf } from './wrapped.ts';

const selected: number[] = [];
const set: {
	selected?: (index: number) => void;
	names?: (names: string[]) => void;
	look?: (look: string) => void;
} = {};

function App() {
	const [names, setNames] = useState(NAMES);
	const [index, setIndex] = useState(0);
	const [look, setLook] = useState('mine');
	set.selected = setIndex;
	set.names = setNames;
	set.look = setLook;
	return createElement(TabBar, {
		className: look,
		'aria-label': 'Sections',
		tabs: tabsOf(names),
		selected: index,
		worker: false,
		onSelect(next) {
			selected.push(next);
			setIndex(next);
		}
	});
}

const root = createRoot(document.querySelector('#app')!);
flushSync(() => root.render(createElement(StrictMode, null, createElement(App))));

Object.assign(window, {
	made,
	selected,
	select: (index: number) => flushSync(() => set.selected!(index)),
	rename: (names: string[]) => flushSync(() => set.names!(names)),
	restyle: (look: string) => flushSync(() => set.look!(look)),
	remove: () => flushSync(() => root.unmount())
});
ready();
