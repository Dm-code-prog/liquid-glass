/**
 * Tells glass when the page behind it may look different: it has
 * scrolled, the window is another size, a picture has loaded, or something
 * in the watched part of the document has changed. The glass then copies
 * the page again (`backdrop.ts`): once for a change, never on every frame.
 */
export function watchPage(changed: () => void, glass: Element) {
	// What changes inside the glass itself is not behind it.
	const mutations = new MutationObserver((records) => {
		if (records.some((record) => !glass.contains(record.target))) changed();
	});
	addEventListener('scroll', changed, { capture: true, passive: true });
	addEventListener('resize', changed);
	// Pictures say they have loaded only to those listening on the way down.
	addEventListener('load', changed, true);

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
			// A page turns dark or light by a class on its `html` or `body`,
			// whatever part of it is watched.
			for (const whole of [document.documentElement, document.body]) {
				if (!roots.some((root) => root.contains(whole))) {
					mutations.observe(whole, { attributes: true });
				}
			}
		},
		stop() {
			mutations.disconnect();
			removeEventListener('scroll', changed, { capture: true });
			removeEventListener('resize', changed);
			removeEventListener('load', changed, true);
		}
	};
}
