'use client';
/**
 * The tab bar for React: a `<nav>` handed to `createTabBar`, and told of
 * every property that changes. Anything else given (a class, a style,
 * `aria-label`) goes on the `<nav>`. It is written without JSX, so it
 * needs no build step of its own.
 */
import {
	createElement,
	forwardRef,
	useEffect,
	useImperativeHandle,
	useRef,
	type HTMLAttributes
} from 'react';
import { createTabBar, type TabBar as Bar, type TabBarOptions } from '../index.ts';

export type TabBarProps = TabBarOptions &
	Omit<HTMLAttributes<HTMLElement>, keyof TabBarOptions | 'children'>;

export type TabBarHandle = {
	/** Looks at the page under the bar again: for what the bar cannot see change (a canvas, an animation). */
	refresh(): void;
};

export const TabBar = forwardRef<TabBarHandle, TabBarProps>(function TabBar(
	{
		tabs,
		selected,
		onSelect,
		onReselect,
		position,
		tint,
		scheme,
		backdrop,
		worker,
		className,
		...rest
	},
	ref
) {
	// Every option, given or not: one left out goes back to what it is when not given.
	const options: TabBarOptions = {
		tabs,
		selected,
		onSelect,
		onReselect,
		position,
		tint,
		scheme,
		backdrop,
		worker
	};
	const host = useRef<HTMLElement>(null);
	const bar = useRef<Bar | null>(null);
	const latest = useRef(options);

	// After every render the bar is told the properties as they are now.
	useEffect(() => {
		latest.current = options;
		bar.current?.update(options);
	});

	// Made once. Made again whenever a property changed, the bar would lose
	// its lens in mid flight.
	useEffect(() => {
		const made = createTabBar(host.current!, latest.current);
		bar.current = made;
		return () => {
			bar.current = null;
			made.destroy();
		};
	}, []);

	useImperativeHandle(ref, () => ({ refresh: () => bar.current?.refresh() }), []);

	// The bar's own class is written here too: React writes the whole attribute whenever `className` changes.
	return createElement('nav', {
		...rest,
		ref: host,
		className: className ? `liquid-glass-tab-bar ${className}` : 'liquid-glass-tab-bar'
	});
});
