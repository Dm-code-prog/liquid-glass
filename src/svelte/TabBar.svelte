<!--
	The tab bar for Svelte: a `<nav>` handed to `createTabBar`, and told of
	every property that changes. `selected` can be bound. Anything else
	given (a class, a style, `aria-label`) goes on the `<nav>`.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { createTabBar, type TabBar, type TabBarOptions } from '../index.ts';
	import { onChoice } from '../tab-bar/tab-bar.ts';

	let {
		tabs,
		selected = $bindable(0),
		onSelect,
		onReselect,
		position,
		tint,
		scheme,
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
		backdrop,
		worker
	});

	let host: HTMLElement;
	let bar = $state.raw<TabBar | null>(null);

	// Made once. Made again whenever a property changed, the bar would lose
	// its lens in mid flight.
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

	/** Looks at the page under the bar again: for what the bar cannot see change (a canvas, an animation). */
	export function refresh() {
		bar?.refresh();
	}
</script>

<!-- The bar's own class is written here too: Svelte writes the whole attribute whenever `class` changes. -->
<nav bind:this={host} {...rest} class={['liquid-glass-tab-bar', given]}></nav>
