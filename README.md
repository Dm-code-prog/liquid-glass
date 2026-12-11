# Liquid Glass

Apple's Liquid Glass for the web, measured against the real thing. The iOS 26
tab bar: the glass, the lens that lifts under a finger, and the way both
move. And a [glass button](#button) of the same glass.

![The bar at rest, lifted under a finger, and dragged between two tabs](docs/finger.webp)

```tsx
import { useState } from 'react';
import { TabBar } from '@dmkozloff/liquid-glass/react';

const tabs = [
	{ label: 'Home', icon: '/icons/home.svg', href: '/' },
	{ label: 'Search', icon: '/icons/search.svg', href: '/search' },
	{ label: 'Saved', icon: '/icons/heart.svg', href: '/saved' }
];

export function Tabs() {
	const [selected, setSelected] = useState(0);
	return <TabBar tabs={tabs} selected={selected} onSelect={setSelected} />;
}
```

That is the whole of it: names, icons, and where each tab goes. Press a tab
and the lens lifts. Drag it and the tabs bend at its rim. Let go and it
settles on the nearest tab.

- **Measured, not styled.** Its numbers come from Apple's own bar in the
  iOS 26.5 simulator, and the tests compare the two pixel by pixel.
- **Still a row of links.** A keyboard reaches the tabs, a screen reader
  reads them, and a link opens in a new window when asked to.
- **Quiet.** Nothing is drawn while nothing moves. Frames come from a
  worker, which keeps its beat even while the page is busy.
- **No dependencies.** About 22 kB gzipped, and a 13 kB worker.

## Use it

```bash
npm install @dmkozloff/liquid-glass
```

### React 18 and later

```tsx
import { TabBar } from '@dmkozloff/liquid-glass/react';

<TabBar tabs={tabs} selected={selected} onSelect={setSelected} />;
```

Without `onSelect` the bar follows a chosen tab's `href`, as a link does.

### Svelte 5

```svelte
<script lang="ts">
	import { TabBar } from '@dmkozloff/liquid-glass/svelte';

	let selected = $state(0);
</script>

<TabBar {tabs} bind:selected />
```

### Any page

```ts
import { createTabBar } from '@dmkozloff/liquid-glass';

const bar = createTabBar(document.querySelector('nav')!, {
	tabs,
	selected: 0,
	onSelect: (index) => show(index)
});

bar.update({ selected: 2 }); // any option but `worker`, at any time
bar.refresh(); // look at the page behind again
bar.destroy(); // the element is as it was
```

Both components are the same bar. They take the same options, pass anything
else (`class`, `style`, `aria-label`) on to the `<nav>`, and give `refresh()`
through `bind:this` or a `ref`. The tabs are made in the browser: a page
rendered on a server has an empty `<nav>` until then.

## Options

| Option       | What it is                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `tabs`       | One to six tabs: `{ label, icon, href? }`. With `href` a tab is a link; without, a button.                         |
| `selected`   | The tab whose page is showing. The bar moves when a tab is chosen, and follows this when you change it.            |
| `onSelect`   | A tab was chosen, by a finger, a click or the keyboard: show its page. Without it the bar follows the tab's link.  |
| `onReselect` | The selected tab was chosen again. An iOS app takes its page back to the top.                                      |
| `position`   | For pages that slide under a finger: where the slide is, in tabs (`1.5` is half way from the second to the third). |
| `tint`       | The selected tab's colour. Any CSS colour, `var(--accent)` too. Apple's blue when not given.                       |
| `scheme`     | `'light'`, `'dark'` or `'auto'` (the device's). The glass still turns dark over a dark page, as Apple's does.      |
| `bottom`     | How far the bar is from the screen's foot: points, or any CSS length. Apple's 21 points when not given.            |
| `backdrop`   | What lies under the bar: an element, several, or a function that finds them. The whole page when not given.        |
| `worker`     | `false` draws on the page instead of in a worker. Read once, when the bar is made.                                 |

On a long page, give `backdrop` the part that can come under the bar: the
whole page is walked each time it is copied. Give the same array or function
each time, not a new one on every render.

### Icons

An icon is a picture's address: SVG, PNG, anything an `<img>` shows. Only its
shape is used. The bar colours it, and fits it into a box 40 points by 30.

```ts
{ label: 'Home', icon: '/icons/home.svg' }
{ label: 'Home', icon: { src: '/icons/house.fill.png', align: 26 } }
```

`align` is for SF Symbols: the width UIKit centres the symbol by, when that
is not the picture's whole width. A picture from another site must be served
with CORS headers.

### Where the bar is

The bar puts itself where Apple's is, 21 points from the screen's sides and
foot. `bottom` moves it up or down: a number of points, or any CSS length.

```tsx
<TabBar tabs={tabs} bottom={32} />
<TabBar tabs={tabs} bottom="2rem" />
```

Its height is Apple's 62 points, and is not yours to change. Nor is its
width: with four tabs or more it takes the screen's, and with fewer it is
only as wide as its tabs need, in the middle, as Apple's is.

## Button

Apple's glass button, in the tab bar's own glass: a name, an icon, and what
a press does.

```tsx
import { Button } from '@dmkozloff/liquid-glass/react';

<Button label="Continue" icon="/icons/arrow.svg" onClick={next} />;
```

```svelte
<script lang="ts">
	import { Button } from '@dmkozloff/liquid-glass/svelte';
</script>

<Button label="Continue" icon="/icons/arrow.svg" onclick={next} />
```

```ts
import { createButton } from '@dmkozloff/liquid-glass';

const button = createButton(document.querySelector('button')!, {
	label: 'Continue',
	icon: '/icons/arrow.svg',
	onClick: next
});
```

It is a real `<button>`, as wide as its name, wherever you put it: the
keyboard presses it, `disabled` works, and anything else you give a component
(`class`, `style`, `aria-label`) is passed on. Under a finger it swells and
lights up, as Apple's does. Without a name it is a circle round its icon:
give it an `aria-label`.

| Option     | What it is                                                               |
| ---------- | ------------------------------------------------------------------------ |
| `label`    | The button's name.                                                       |
| `icon`     | A picture's address, as a tab's: only its shape is used.                 |
| `onClick`  | The button was pressed. In Svelte, `onclick`.                            |
| `size`     | `'large'` is Apple's large button, 50 points tall. 34 when not given.    |
| `scheme`   | `'light'`, `'dark'` or `'auto'`, as the bar's.                           |
| `backdrop` | What lies under the button, as the bar's. The whole page when not given. |
| `worker`   | `false` draws on the page instead of in a worker. Read once.             |

Its height is Apple's and not yours to change; its width is, with CSS.

## How close it is

![Apple's bar above, this one below](docs/apple.png)

Apple's bar in the iOS 26.5 simulator above, this one in Chrome below, over
the same calibration picture with a finger held on the second tab.

Mean difference per pixel, of 255, over the glass in photographs of Apple's
bar (the tabs' names and the bar's very edge are counted apart):

| The bar                       | Difference |
| ----------------------------- | ---------- |
| At rest                       | 1.4        |
| Lens lifted under a finger    | 6.4        |
| Lens dragged between two tabs | 14.6       |

The motion is held to recordings of Apple's: taps, presses, drags and flicks.
[`tests/README.md`](tests/README.md) has every tolerance, the known gaps, and
how to measure Apple's bar again.

## Develop

Node 24 and pnpm.

```bash
pnpm install
```

```bash
pnpm test
```

```bash
pnpm bench
```

```bash
pnpm build
```

`pnpm test` needs Chrome and takes about three minutes; `pnpm test:unit`
takes a second. The comparison with Apple's pixels needs Apple's own
symbols, which are not this repository's to carry: see
[`tests/README.md`](tests/README.md).

## Licence

[MIT](LICENSE). Not affiliated with Apple. Liquid Glass, iOS and SF Symbols are Apple's.
