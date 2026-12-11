<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { createButton, type Button, type ButtonOptions } from '../index.ts';
	import { buttonWidth } from '../button/button.ts';

	let {
		label,
		icon,
		size,
		scheme,
		backdrop,
		worker,
		class: given,
		...rest
	}: Omit<ButtonOptions, 'onClick'> & Omit<HTMLButtonAttributes, keyof ButtonOptions> = $props();

	const options = $derived({ label, icon, size, scheme, backdrop, worker });

	let host: HTMLButtonElement;
	let button = $state.raw<Button | null>(null);

	$effect(() => {
		const made = createButton(
			host,
			untrack(() => options)
		);
		button = made;
		return () => {
			button = null;
			made.destroy();
		};
	});

	$effect(() => button?.update(options));

	/** Looks at the page again: for what the button cannot see change (a canvas, an animation). */
	export function refresh() {
		button?.refresh();
	}
</script>

<!-- The button's own class, size and width too: Svelte writes the whole attribute whenever `class` or `style` changes. -->
<button
	bind:this={host}
	type="button"
	{...rest}
	class={['liquid-glass-button', given]}
	data-size={size === 'large' ? 'large' : undefined}
	style:--liquid-glass-button-width={buttonWidth({ label, icon, size })}
></button>
