<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { createTabBar, type TabBar, type TabBarOptions } from '../index.ts';
	import { gapOf, onChoice, widthOf } from '../tab-bar/tab-bar.ts';

	let {
		tabs,
		selected = $bindable(0),
		onSelect,
		onReselect,
		position,
		tint,
		scheme,
		bottom,
		backdrop,
		worker,
		class: given,
		...rest
	}: TabBarOptions & Omit<HTMLAttributes<HTMLElement>, keyof TabBarOptions> = $props();

	const options = $derived({
		tabs,
		selected,
		onSelect,
		onReselect,
		position,
		tint,
		scheme,
		bottom,
		backdrop,
		worker
	});

	let host: HTMLElement;
	let bar = $state.raw<TabBar | null>(null);

	// Made once: made again whenever a property changed, the bar would lose its lens in mid flight.
	$effect(() => {
		const made = createTabBar(
			host,
			untrack(() => options)
		);
		onChoice(made, (index) => (selected = index));
		bar = made;
		return () => {
			bar = null;
			made.destroy();
		};
	});

	$effect(() => bar?.update(options));

	/** Looks at the page again: for what the bar cannot see change (a canvas, an animation). */
	export function refresh() {
		bar?.refresh();
	}
</script>

<!-- The bar's own class, gap and width too: Svelte writes the whole attribute whenever `class` or `style` changes. -->
<nav
	bind:this={host}
	{...rest}
	class={['liquid-glass-tab-bar', given]}
	style:--liquid-glass-bottom={gapOf(bottom)}
	style:--liquid-glass-width={widthOf(tabs)}
></nav>
