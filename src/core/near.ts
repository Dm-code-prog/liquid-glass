type Rect = { left: number; top: number; right: number; bottom: number };

/** With more than this many elements not yet heard of, all are gone through. */
const UNHEARD = 2000;
/** A part of the page looked at anew, when the glass has moved, no sooner than this (milliseconds). */
const WAIT = 300;

export type Near = ReturnType<typeof watchNear>;

/**
 * Follows the elements within `room` pixels of an area, but for `glass` and what is in it.
 * What it knows is a frame old: `within` vouches for elements that have since come up to
 * half of `room` nearer.
 */
export function watchNear(glass: Element, room: number) {
	let roots: readonly Element[] = [];
	let watcher: IntersectionObserver | null = null;
	/** What the watcher looks at, as built, and the size of the screen then. */
	let built: { part: Rect; width: number; height: number } | null = null;
	let wanted: Rect | null = null;
	let waiting: ReturnType<typeof setTimeout> | null = null;
	const near = new Set<Element>();
	/** Watched, and not yet heard of: taken to be near. */
	const unheard = new Set<Element>();
	let known: Set<Element> | null = null;
	let stopped = false;
	let tried = false;

	const each = (root: Element, run: (el: Element) => void) => {
		if (root === glass || glass.contains(root)) return;
		const all = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, (node) =>
			node === glass ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
		);
		for (let el: Node | null = root; el; el = all.nextNode()) run(el as Element);
	};
	const add = (el: Element) => {
		watcher?.observe(el);
		unheard.add(el);
	};
	const drop = (el: Element) => {
		watcher?.unobserve(el);
		near.delete(el);
		unheard.delete(el);
	};

	const changes = new MutationObserver((records) => {
		if (!watcher) return;
		for (const record of records) {
			for (const node of record.removedNodes) if (node instanceof Element) each(node, drop);
			for (const node of record.addedNodes) {
				if (node instanceof Element && node.isConnected) each(node, add);
			}
		}
		known = null;
	});

	function heard(entries: IntersectionObserverEntry[]) {
		for (const entry of entries) {
			unheard.delete(entry.target);
			if (entry.isIntersecting && entry.target.isConnected) near.add(entry.target);
			else near.delete(entry.target);
		}
		known = null;
	}

	function build() {
		waiting = null;
		tried = true;
		watcher?.disconnect();
		watcher = null;
		built = null;
		near.clear();
		unheard.clear();
		known = null;
		if (stopped || !wanted || typeof IntersectionObserver === 'undefined') return;
		const part = {
			left: wanted.left - room,
			top: wanted.top - room,
			right: wanted.right + room,
			bottom: wanted.bottom + room
		};
		const margin = [-part.top, part.right - innerWidth, part.bottom - innerHeight, -part.left]
			.map((side) => `${Math.round(side)}px`)
			.join(' ');
		try {
			// The document as the root: the margins are counted in a frame within another page too.
			watcher = new IntersectionObserver(heard, { root: document, rootMargin: margin });
		} catch {
			return;
		}
		built = { part, width: innerWidth, height: innerHeight };
		for (const root of roots) each(root, add);
	}

	return {
		/** Watches these parts of the document, in place of any watched before. */
		observe(next: readonly Element[]) {
			roots = [...next];
			changes.disconnect();
			for (const root of roots) changes.observe(root, { subtree: true, childList: true });
			if (waiting === null && wanted) waiting = setTimeout(build, 0);
		},
		/**
		 * The elements that may show in `area` (viewport pixels), and those they are in:
		 * no other need be gone through. Null while that is not known: all must be.
		 */
		within(area: Rect): ReadonlySet<Element> | null {
			const slack = room / 2;
			// The watcher's part is held to the screen's edges: it moves with the right and the bottom ones.
			const covered =
				built &&
				built.part.left <= area.left - slack &&
				built.part.top <= area.top - slack &&
				built.part.right + innerWidth - built.width >= area.right + slack &&
				built.part.bottom + innerHeight - built.height >= area.bottom + slack;
			if (!covered) {
				wanted = { left: area.left, top: area.top, right: area.right, bottom: area.bottom };
				// The first time at once; then no sooner than the glass has come to rest.
				if (waiting !== null) clearTimeout(waiting);
				waiting = setTimeout(build, built || tried ? WAIT : 0);
				return null;
			}
			if (unheard.size > UNHEARD) return null;
			if (!known) {
				const all = new Set<Element>();
				const up = (from: Element) => {
					for (let el: Element | null = from; el && !all.has(el); el = el.parentElement)
						all.add(el);
				};
				near.forEach(up);
				unheard.forEach(up);
				known = all;
			}
			return known;
		},
		stop() {
			stopped = true;
			if (waiting !== null) clearTimeout(waiting);
			changes.disconnect();
			watcher?.disconnect();
			watcher = null;
			built = null;
			near.clear();
			unheard.clear();
			known = null;
		}
	};
}
