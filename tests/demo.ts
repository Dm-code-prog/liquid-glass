/**
 * The tab bar made as the README says, with icons of its own and nothing
 * else of the harness: for the tests of what a page is promised
 * (`api.test.mjs`), and for the README's pictures (`pictures.mjs`).
 *
 *   ?plain=1          without the links' addresses: the tabs are buttons
 *   ?tab=<0..3>       the selected tab
 *   ?scheme=dark|light
 *   ?page=feed        a page of an app under the bar, scrolled `?scroll=` points
 *   ?photos=a.jpg|b   the page is a gallery of these, from `tests/photos/`
 *   ?bottom=<points>  how far the bar is from the screen's foot
 *   ?tall=1           the page's `html` and `body` only as tall as the screen
 *   ?foreign=<url>    a picture from another site under the bar
 *   ?follow=1         without `onSelect`: the bar follows its tabs' links
 *   ?worker=0         draw on the page, where the pictures' script can step the clock
 */
import { createTabBar, type Tab } from '../src/index.ts';
import { glassOf } from '../src/tab-bar/tab-bar.ts';
import { drawn } from './ready.ts';

const query = new URLSearchParams(location.search);
const scheme = query.get('scheme') === 'dark' ? 'dark' : query.has('scheme') ? 'light' : 'auto';

if (query.get('page') === 'feed') {
	// Tiles in plain colours running into one another down the tile; the last,
	// which the bar lies over, has no name to show through beside it.
	const tiles: [name: string, from: string, to: string, wide?: boolean][] = [
		['Morning swim', '#0aa5c2', '#0b4f8a', true],
		['Citrus', '#ffc400', '#ff7a00'],
		['Coral reef', '#ff6f61', '#d81e5b'],
		['Pine forest', '#2fb36d', '#0c5c4a'],
		['Night drive', '#1d2b64', '#0b0f2b'],
		['Open water', '#12c2e9', '#0652dd', true],
		['Saffron', '#ffb347', '#e8590c'],
		['Meadow', '#a8e063', '#1e9e55'],
		['', '#0b4f8a', '#061a40', true]
	];
	document.body.className = scheme === 'dark' ? 'feed dark' : 'feed';
	const photos = query.get('photos')?.split('|') ?? [];
	const main = document.querySelector('main')!;
	if (photos.length) {
		main.innerHTML =
			'<h1>Library</h1><section class="gallery">' +
			Array.from(
				{ length: 30 },
				(_, n) => `<img alt="" src="./photos/${photos[n % photos.length]}">`
			).join('') +
			'</section>';
		await Promise.all([...main.querySelectorAll('img')].map((picture) => picture.decode()));
	} else {
		main.innerHTML =
			'<h1>Listen now</h1><section>' +
			tiles
				.map(
					([name, from, to, wide]) =>
						`<div${wide ? ' class="wide"' : ''} style="background: linear-gradient(${from}, ${to})">${name}</div>`
				)
				.join('') +
			'</section>';
	}
	if (query.has('tall')) {
		document.documentElement.style.height = document.body.style.height = '100%';
	}
	scrollTo(0, Number(query.get('scroll') ?? 0));
}

const foreign = query.get('foreign');
if (foreign) {
	const picture = new Image();
	picture.src = foreign;
	picture.style.cssText = 'position: fixed; inset: auto 0 0; width: 100%; height: 120px';
	document.body.append(picture);
	await picture.decode();
}

const tabs: Tab[] = ['Home', 'Search', 'Saved', 'Profile'].map((label, index) => ({
	label,
	icon: `./icons/${['home', 'search', 'heart', 'person'][index]}.svg`,
	...(query.has('plain') ? {} : { href: `#${label.toLowerCase()}` })
}));

const selected: number[] = [];
const reselected: number[] = [];
const bar = createTabBar(document.querySelector('nav')!, {
	tabs,
	selected: Number(query.get('tab') ?? 0),
	scheme,
	...(query.has('bottom') ? { bottom: Number(query.get('bottom')) } : {}),
	...(query.has('follow') ? {} : { onSelect: (index: number) => selected.push(index) }),
	onReselect: (index) => reselected.push(index),
	worker: query.get('worker') !== '0'
});

const glass = glassOf(bar)!;
Object.assign(window, { bar, glass, tabs, selected, reselected });
void drawn(glass);
