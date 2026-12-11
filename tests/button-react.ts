/** The React button on a page of its own, in strict mode, for `button.test.mjs`. */
import { createElement, StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Button } from '../src/react/index.ts';
import { placed } from './ready.ts';
import { made } from './wrapped.ts';

const pressed: string[] = [];
const set: { label?: (label: string) => void; look?: (look: string) => void } = {};

function App() {
	const [label, setLabel] = useState('Continue');
	const [look, setLook] = useState('mine');
	set.label = setLabel;
	set.look = setLook;
	return createElement(Button, {
		className: look,
		label,
		icon: './icons/heart.svg',
		'aria-describedby': 'app',
		worker: false,
		onClick: () => pressed.push(label)
	});
}

const root = createRoot(document.querySelector('#app')!);
flushSync(() => root.render(createElement(StrictMode, null, createElement(App))));

Object.assign(window, {
	made,
	pressed,
	rename: (label: string) => flushSync(() => set.label!(label)),
	restyle: (look: string) => flushSync(() => set.look!(look)),
	remove: () => flushSync(() => root.unmount())
});
void placed();
