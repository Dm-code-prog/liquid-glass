/**
 * Glass buttons where the reference app has Apple's (`tests/README.md`): regular and large, each
 * with a symbol and without, 60 points from the left.
 *
 *   ?bg=name        a picture from `backgrounds/` behind them
 *   ?scheme=light   the light glass (dark, when not given)
 *   ?label=Name     the buttons' name, when not `Continue`
 *   ?worker=0       draw on the page, where the tests can reach the engine
 *   ?hold=2         a finger held on that button's middle
 */
import { createButton } from '../src/index.ts';
import { glassOfButton } from '../src/button/button.ts';
import { drawn } from './ready.ts';

const query = new URLSearchParams(location.search);
const page = document.querySelector<HTMLElement>('.page')!;
const main = document.querySelector('main')!;
const scheme = query.get('scheme') === 'light' ? 'light' : 'dark';
const ground = query.get('ground') ?? (scheme === 'light' ? '#fff' : '#000');
page.style.background = ground;
document.body.style.background = ground;

const bg = query.get('bg');
if (bg) {
	const image = new Image();
	image.src = `./backgrounds/${bg}.png`;
	await image.decode();
	page.append(image);
}

/** A disc as wide as Apple's `circle.fill` is at this size. */
const DOT = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5"/></svg>'
)}`;
const TOPS = [214, 288 + 1 / 3, 362 + 2 / 3, 453];
const pressed: number[] = [];
const label = query.get('label') ?? 'Continue';

const buttons = TOPS.map((top, index) => {
	const host = document.createElement('button');
	Object.assign(host.style, { position: 'absolute', left: '60px', top: `${top}px` });
	main.append(host);
	return createButton(host, {
		label,
		icon: index % 2 ? undefined : DOT,
		size: index > 1 ? 'large' : 'regular',
		scheme,
		backdrop: page,
		worker: query.get('worker') !== '0',
		onClick: () => pressed.push(index)
	});
});
const glasses = buttons.map((button) => glassOfButton(button)!);

if (query.get('hold')) {
	const held = main.querySelectorAll('button')[Number(query.get('hold'))];
	glasses[Number(query.get('hold'))].engine?.receive({ type: 'down', at: held.offsetWidth / 2 });
}

Object.assign(window, { buttons, glasses, pressed });
await Promise.all(glasses.map(drawn));
