/** Liquid Glass for Svelte 5. */
export { default as TabBar } from './TabBar.svelte';
import type { TabBar as Bar } from '../index.ts';

export type { Icon, Scheme, Tab, TabBarOptions } from '../index.ts';
/** What a `TabBar` bound with `bind:this` can be asked to do. */
export type TabBarHandle = Pick<Bar, 'refresh'>;
