/** The Svelte button on a page of its own, for `button.test.mjs`. */
import { mount, unmount } from 'svelte';
import { Button } from '../src/svelte/index.ts';
import { placed } from './ready.ts';
import { made } from './wrapped.ts';

const state = $state({ label: 'Continue', look: 'mine' });
const pressed: string[] = [];

const app = mount(Button, {
	target: document.querySelector('#app')!,
	props: {
		get class() {
			return state.look;
		},
		get label() {
			return state.label;
		},
		icon: './icons/heart.svg',
		'aria-describedby': 'app',
		worker: false,
		onclick: () => pressed.push(state.label)
	}
});

Object.assign(window, {
	made,
	pressed,
	rename: (label: string) => (state.label = label),
	restyle: (look: string) => (state.look = look),
	remove: () => unmount(app)
});
void placed();
