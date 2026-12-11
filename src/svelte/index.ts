/** Liquid Glass for Svelte 5. */
export { default as TabBar } from './TabBar.svelte';
export { default as Button } from './Button.svelte';
import type { Button as Glass, TabBar as Bar } from '../index.ts';

export type { ButtonOptions, Icon, Scheme, Tab, TabBarOptions } from '../index.ts';
/** What a `TabBar` bound with `bind:this` can be asked to do. */
export type TabBarHandle = Pick<Bar, 'refresh'>;
/** What a `Button` bound with `bind:this` can be asked to do. */
export type ButtonHandle = Pick<Glass, 'refresh'>;
