# Liquid Glass

Apple's Liquid Glass for the web, measured against the real thing. The first
piece is the iOS 26 tab bar: the glass, the lens that lifts under a finger,
and the way both move.

![The tab bar over a page](docs/bar-light.png)

```ts
import { createTabBar } from '@dmkozloff/liquid-glass';

createTabBar(document.querySelector('nav')!, {
	tabs: [
		{ label: 'Home', icon: '/icons/home.svg', href: '/' },
		{ label: 'Search', icon: '/icons/search.svg', href: '/search' },
		{ label: 'Saved', icon: '/icons/heart.svg', href: '/saved' }
	],
	selected: 0
});
```

That is the whole of it: names, icons, and where each tab goes. A chosen tab's
link is followed. To show the page yourself, give `onSelect`:

```ts
createTabBar(nav, { tabs, selected: 0, onSelect: (index) => show(index) });
```

- **Measured, not styled.** Its numbers come from Apple's own bar in the
  iOS 26.5 simulator, and the tests compare the two pixel by pixel.
- **Still a row of links.** A keyboard reaches the tabs, a screen reader
  reads them, and a link opens in a new window when asked to.
- **Quiet.** Nothing is drawn while nothing moves. Frames come from a
  worker, which keeps its beat even while the page is busy.
- **No dependencies.** About 22 kB gzipped, and a 13 kB worker.

## The bar under a finger

![At rest, lifted, and dragged between two tabs](docs/finger.png)

Press a tab and the lens lifts. Drag it and the tabs bend at its rim. Let go
and it settles on the nearest tab.

## Use it

```bash
npm install @dmkozloff/liquid-glass
```

### Any page

```ts
import { createTabBar } from '@dmkozloff/liquid-glass';

const bar = createTabBar(element, { tabs, selected: 0, onSelect });

bar.update({ selected: 2 }); // any option but `worker`, at any time
bar.refresh(); // look at the page behind again
bar.destroy(); // the element is as it was
```

### Svelte 5

```svelte
<script lang="ts">
	import { TabBar } from '@dmkozloff/liquid-glass/svelte';

	let selected = $state(0);
</script>

<TabBar {tabs} bind:selected />
```

### React 18 and later

```tsx
import { useState } from 'react';
import { TabBar } from '@dmkozloff/liquid-glass/react';

export function Tabs() {
	const [selected, setSelected] = useState(0);
	return <TabBar tabs={tabs} selected={selected} onSelect={setSelected} />;
}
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
foot. Those rules weigh nothing, so any rule of yours wins. Its height is
Apple's 62 points, and is not yours to change.

```css
nav.liquid-glass-tab-bar {
	bottom: 2rem;
	max-width: 20rem;
}
```

## Without WebGL

The same links show as a plain bar, and work the same. `data-liquid-glass` on the
element is `on` or `off`. Two properties set the plain bar's colours:

```css
nav {
	--liquid-glass-plain: white;
	--liquid-glass-plain-selected: gainsboro;
}
```

People who ask their device for less motion get the selection moved at once,
without the flight.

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

## How it works

![The parts of the tab bar](docs/architecture.svg)

A page cannot be read back from the screen, so the bar paints its own copy of
what lies under it from the DOM, frosts it and bends it in a shader. The
tabs' links stay in the page, their names unseen over the canvas. Touches go to the
engine, which steps exact springs and draws one frame at a time.

`@dmkozloff/liquid-glass/core` is what the next pieces of glass will be made of: the
page's copy, the WebGL surface, frosting, Apple's shapes, the springs.

## Limits

- The page's copy has plain backgrounds, gradients that run downwards, images,
  canvases and text. Background images, borders, shadows, rounded corners,
  transforms, SVG and video are left out.
- A picture from another site is copied only if it is shown with
  `crossorigin`, and the site allows it.
- The bar sees the page scroll, resize and change. It cannot see a canvas
  being drawn or a CSS animation: call `refresh()` while one runs under it.
- The selected tab's name is the tint on glass, as Apple's is. On light glass
  Apple's blue is under WCAG AA; give a darker `tint` where that matters.
- The tabs run from left to right, whatever the page's language.
- The bar is made for a phone: it is never wider than 26rem unless you say
  so.
- The worker is loaded with `new URL('./worker.js', import.meta.url)`, which
  Vite, webpack 5 and Parcel understand. Where it cannot be started the bar
  draws on the page.
- `@dmkozloff/liquid-glass/core` is what the bar is built from, and may change in any
  release before 1.0.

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
