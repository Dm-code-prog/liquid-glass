/**
 * The Svelte component on a page of its own, its properties held in state
 * the tests change (`wrappers.test.mjs`).
 */
import { mount, unmount } from 'svelte';
import { TabBar } from '../src/svelte/index.ts';
import { made, NAMES, ready, tabsOf } from './wrapped.ts';

const state = $state({ names: NAMES, selected: 0, look: 'mine' });
const selected: number[] = [];

const app = mount(TabBar, {
	target: document.querySelector('#app')!,
	props: {
		get class() {
			return state.look;
		},
		'aria-label': 'Sections',
		get tabs() {
			return tabsOf(state.names);
		},
		// Bound, as `bind:selected` binds it: the bar sets it when a tab is chosen.
		get selected() {
			return state.selected;
		},
		set selected(index: number) {
			state.selected = index;
		},
		worker: false,
		onSelect: (index: number) => selected.push(index)
	}
});

Object.assign(window, {
	made,
	selected,
	select: (index: number) => (state.selected = index),
	rename: (names: string[]) => (state.names = names),
	restyle: (look: string) => (state.look = look),
	remove: () => unmount(app)
});
ready();
