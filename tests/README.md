# The tab bar's tests

The bar (`src/tab-bar/`) is a copy of Apple's Liquid Glass tab bar, so its
tests compare it with Apple's own: photographs and recordings of a SwiftUI
`TabView` with four tabs, in the iOS 26.5 simulator (iPhone 17 Pro, 3
pixels to a point).

    pnpm test        everything (about three minutes; needs Chrome)
    pnpm test:unit   the springs, the layout, the motion and the look only (a second)
    pnpm bench       the benchmarks; fails when a budget is passed

The pixel tests draw the symbols Apple's bar was photographed with (SF
Symbols: `globe.europe.africa.fill`, `calendar.badge.checkmark`, `target`,
`gear`). They are Apple's, licensed for its platforms, and not this
repository's to carry: `serve.mjs` reads them from `tests/symbols/`, which
git ignores, as `<name>@3x.png`, each in a box of 40 by 30 points at three
pixels to a point. Without them `pixels.test.mjs` is skipped, and the other
tests draw the package's own icons (`icons/`) in their place.

## What is tested

| File                | What it holds the bar to                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spring.test.ts`    | The springs are exact: the same at 60 and 120 frames a second and in one step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `layout.test.ts`    | The tabs' buttons are where UIKit puts them: its own frames for the English, French and Russian names on bars of four widths, one long name, four short ones, and bars of one, two and three tabs, which are only as wide as their names need.                                                                                                                                                                                                                                                                                                                                                                                                      |
| `motion.test.ts`    | The motion against Apple's, recorded (`reference/motion.json`): nine taps (near and far, left and right, short and long, on the selected tab), a press on another tab and one beside a tab's middle, letting go, a steady drag, a flick and back; and between unequal tabs (the Russian names) four taps and the same flick. A tap step by step: glass, rim, fill, the light under the finger. Then what a touch picks (and that a tap on the selected tab picks nothing but is told), also where buttons lie over one another, the lens's width under a finger and in flight, the ends, a touch taken away, quick taps, a late frame, less motion. |
| `look.test.ts`      | The glass's tone over a page, and when it turns from dark to light.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pixels.test.mjs`   | The bar as drawn against Apple's, pixel by pixel: 33 pictures at rest, 12 with the French and the Russian names, 13 with the lens lifted under a finger, 4 with it dragged between two tabs, 9 with a thin line for every symbol and the lens's rim over it. And over the first four sets, the bar's edge and its shadow.                                                                                                                                                                                                                                                                                                                           |
| `gestures.test.mjs` | A real pointer in Chrome, drawn from the worker and from the page: taps, drags, a cancelled touch; nothing drawn at rest; the worker drawing while the page is stuck; the plain bar without WebGL.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `api.test.mjs`      | What a page is promised, on the bar made as the README says (`demo.html`): where it is, its tabs as links or buttons with the selected one marked, the keyboard, a tap told once, a click that asks for a new window, options changed after it is made, a page's own styles kept out, the bar taken away, the plain bar chosen by a click.                                                                                                                                                                                                                                                                                                          |
| `wrappers.test.mjs` | The Svelte and the React components (`svelte.html`, `react.html`): each is one bar, made once, kept while its properties change, and gone when the component is. React in strict mode.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `button.test.mjs`   | The glass button (`buttons.html`) against Apple's `.buttonStyle(.glass)`: its four sizes, the glass's tone over black, grey and white, its solid name, how far it swells under a finger; a tap told once, a finger let go beside it, the keyboard, `disabled`, options changed, the plain button without WebGL; the Svelte and the React components.                                                                                                                                                                                                                                                                                                |
| `dist.test.mjs`     | The package as it is published (`scripts/build.mjs`): built, and the same three pages opened on what was built in place of the sources.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `bench.mjs`         | What a frame costs, what a copy of the page costs, the worker's 120 Hz beat.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## How close it is

The pixel tests print the mean, over the bar's pixels, of the greatest
difference of red, green and blue (of 255):

- at rest, 1.4 (1.9 counting the tabs' names: in an iPhone's own browser
  the names not under the selection are Apple's to the pixel, in Chrome the
  face's weights are a little off);
- at rest with the French and the Russian names, 0.5 (1.4 with the names):
  fewer and plainer pictures than the English ones;
- round the lifted lens, 6.4: its fine fringe of colour is close, not the
  same;
- round the wider lens of a bar of three tabs, 9.7: where the page beside
  the bar shows through the lens's upper and lower edge, Apple's band is
  drawn out along the lens and its ends are fringed with colour further
  than this one's;
- round a lens dragged between two tabs, 14.6: the tabs bent and coloured
  at its rim are hard edges and fine streaks, and one a third of a point
  out of place counts in full;
- at the rim over the calibration's thin line, 13.2, for the same reason.

Those means are over the pixels the bar covers whole. Its edge, the pixels
the bar or the lens covers only in part, laid over the page as the screen
lays them, is counted apart: 10.7 at rest (2.0 over white, 5.1 over black),
5.9 with the French and the Russian names, 18.0 round the lifted lens, 17.6
round the dragged one. A hairline of a pixel is a third of a point: half a
pixel out of place counts in full. The bar's shadow is within 0.2 (0.6
round the lifted lens).

The motion tests hold the lens and the bar to Apple's, in points, over
each recorded gesture: the lens's width within 4.5 and its height within 4,
the bar's swelling within 1.4, the lens going out within 40 ms of Apple's,
the capsule's width after a tap within 3. The lens's place in flight is
within 11: the finger's time in a film is known only to a frame, and in a
frame the lens goes 15 points. Under a flicked finger the lens's place is
within 3 and its width within 3.5 (4 where the tabs are unequal). In the
taps between unequal tabs its width is within 5.5 and the capsule that
comes back within 6.

Known gaps: a sawtooth of hard edges under the glass (`dark-saw`) is 7.9 of
255 off. A lens dragged and held rests half a point further right in
Apple's bar than in ours (the rim's cases put ours where Apple's was). Where
the rim squeezes a symbol hardest Apple's streaks are fine lines and ours
can break into dots. After a flick Apple's lens swings wide and thin once
and is still; ours is a spring that rings a little longer, for a few frames
7 points from Apple's. A lens landing on a wider tab comes back as a
capsule up to 10 points narrower than Apple's for a few frames. In the
films of the taps between unequal tabs the finger's times were not
recorded: they are set where the bar's swelling and the lens's place fit
best, so those cases say less about when than the English ones.

## What cannot be tested here

The simulator's screen runs at 60 Hz, and so does Chrome's. That the
worker's frames reach a ProMotion screen at 120 a second can only be seen on
a real iPhone. The benchmark shows the worker keeping a 120 Hz beat, and
keeping it while the page's thread is stuck.

## Measuring Apple's bar again

The reference app is a SwiftUI `TabView` with the four tabs and the tint
`#0598fa`, showing one of the pictures in `backgrounds/` full screen, 32
pixels higher than the screen. For each picture: launch it in the simulator
with the picture and the selected tab, `xcrun simctl io <device> screenshot`,
and keep rows 2292 to 2622 of the screenshot (the strip from 764 points
down) as `reference/<name>.png`, listed in `reference/cases.json` (and,
with the names of another language, in `reference/languages.json`). For the
lifted lens, a scripted touch is held on a tab while the screenshot is
taken (`reference/held.json`: `hold` is where the finger is, in points
along the bar; `reference/held-three.json` is the same on a bar of three
French tabs, which is narrower and whose lens is wider). For the lens between two tabs the touch goes down on the
selected tab, is dragged and held there (`reference/dragged.json`: `drag`
is where the finger ends). These must be screenshots, not frames of a film:
a film halves the colour's sharpness, and the fringe is colour.

The lens's optics over the tabs (`OPTICS.content`, `chroma`, `hues`,
`LENS_HUE`) are fitted to a calibration: the reference app shows one
picture for every symbol, a line 2 points wide and 30 tall
(`marks/line.png`), in a white tint, so that each colour's own picture can
be told apart. The touch goes down on the first tab's middle and is dragged
to nine places 2 points apart, so that the lens's right rim passes over the
second tab's line (`reference/rim.json`, `rim-line-<where the finger
was>.png`). On the bar's middle row the line's red, green and blue
pictures are read off one by one: where each peaks, how high and how wide.

Where UIKit puts the tabs is read from its own view tree (the reference
app, given `-names "A|B|C|D"` and `-dump <file>`, prints the frames of
`_UITabButton` and of the image and the label in each): with the English
names, on a bar 360 wide, four buttons 95 wide, 85 2/3 apart, the first 4
in. The rule behind them (`TABS` in `metrics.ts`, `layout.ts`) was found by
giving the app names of chosen widths and bars of other widths: the
buttons are equal while the widest name allows, and each as wide as its
own name and 40 points when not (French, Russian), lying over one another
by the same amount. A label's left edge and a symbol's are a whole number
of points into the button; the names are in the system face at 10 points,
weight 510, and 590 under the selection, each label as wide as its words
in its own weight, to the next pixel.

A bar of one, two or three tabs does not fill the screen (the same app,
`-names "A|B|C"`): its buttons are equal, each as wide as the widest name
and 40 points and at least 94, lying 8 over one another, and the bar is
only as wide as they need, in the screen's middle with its left edge on a
whole point. Three English names make a bar 274 wide, three French 329,
two tabs 188, one 102; a name too long for the screen takes it all, as
four tabs and more always do.

Which tab a touch is on, where buttons lie over one another, was found by
tapping along the bar a few points apart with each tab selected: the
selected tab has all of its own button, elsewhere the left one of two
wins. The lens under a finger takes the width of the tab the finger is on
(`SPRINGS.breadth`); flying, it is no wider than the tab its middle is
over, and widens more slowly (`SPRINGS.broaden`): both from the films with
the Russian names, with the English film of the same flick taken out to
leave the width alone.

The motion is filmed (`xcrun simctl io <device> recordVideo`) under a
scripted touch, and every frame measured: the bar's ends on its middle row,
the lens's ends on the rows between the symbols and the names, its top and
foot on its middle column, and whether its rim is lit (`lit`).
`reference/motion.json` holds those numbers in the bar's own points, with
the touches that were played. The `tap-…` cases were filmed with the
finger's own times (down, and up 30, 120 or 250 ms later), so they say when
the lens goes out; the film's frames come 17 ms apart and some are
repeated, so no time in them is better than that. A frame's time is the
film's own (`ffprobe -show_entries frame=best_effort_timestamp_time`),
never its number: the simulator films only when the screen changes, at no
steady rate, and frames numbered by `ffmpeg` at the film's mean rate once
made every motion here look half again as fast as it was. A scripted
touch takes about 17 ms longer over each of its points than asked.

`harness.html` shows the bar alone over a picture (`?bg=`, `?tab=`,
`?scheme=`, `?names=`, `?hold=`, `?drag=`, `?mark=`, `?tint=`, `?worker=0`, `?beat=1`,
and `?tune=` to try other numbers in place of `metrics.ts`'s). It makes the
bar as any page does and then reaches behind it (`glassOf`) for what only
tests need: the engine's clock stepped by hand, what was drawn, how fast.
