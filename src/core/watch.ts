/**
 * Tells glass when the page behind it may look different: a scroll, a resize,
 * a picture loaded, or a change in the watched part of the document.
 */
export function watchPage(
	/** After a scroll and nothing else, with what scrolled: the document, or an element. */
	changed: (scrolled?: EventTarget) => void,
	glass: Element
) {
	// What changes inside the glass itself is not behind it.
	const mutations = new MutationObserver((records) => {
		if (records.some((record) => !glass.contains(record.target))) changed();
	});
	const scrolled = (event: Event) => changed(event.target ?? undefined);
	const other = () => changed();
	addEventListener('scroll', scrolled, { capture: true, passive: true });
	addEventListener('resize', other);
	// Pictures say they have loaded only to those listening on the way down.
	addEventListener('load', other, true);

	return {
		/** Watches these parts of the document, in place of any watched before. */
		observe(roots: readonly Element[]) {
			mutations.disconnect();
			for (const root of roots) {
				mutations.observe(root, {
					subtree: true,
					childList: true,
					characterData: true,
					attributes: true
				});
			}
			// A page turns dark or light by a class on its `html` or `body`, whatever part is watched.
			for (const whole of [document.documentElement, document.body]) {
				if (!roots.some((root) => root.contains(whole))) {
					mutations.observe(whole, { attributes: true });
				}
			}
		},
		stop() {
			mutations.disconnect();
			removeEventListener('scroll', scrolled, { capture: true });
			removeEventListener('resize', other);
			removeEventListener('load', other, true);
		}
	};
}
