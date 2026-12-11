'use client';
/** Written without JSX, so it needs no build step of its own. */
import {
	createElement,
	forwardRef,
	useEffect,
	useImperativeHandle,
	useRef,
	type ButtonHTMLAttributes
} from 'react';
import { createButton, type Button as Glass, type ButtonOptions } from '../index.ts';

export type ButtonProps = Omit<ButtonOptions, 'onClick'> &
	Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonOptions | 'children'> &
	Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>;

export type ButtonHandle = {
	/** Looks at the page again: for what the button cannot see change (a canvas, an animation). */
	refresh(): void;
};

export const Button = forwardRef<ButtonHandle, ButtonProps>(function Button(
	{ label, icon, size, scheme, backdrop, worker, className, ...rest },
	ref
) {
	// Every option, given or not: one left out goes back to its default. `onClick` is React's own.
	const options: ButtonOptions = { label, icon, size, scheme, backdrop, worker };
	const host = useRef<HTMLButtonElement>(null);
	const button = useRef<Glass | null>(null);
	const latest = useRef(options);

	useEffect(() => {
		latest.current = options;
		button.current?.update(options);
	});

	useEffect(() => {
		const made = createButton(host.current!, latest.current);
		button.current = made;
		return () => {
			button.current = null;
			made.destroy();
		};
	}, []);

	useImperativeHandle(ref, () => ({ refresh: () => button.current?.refresh() }), []);

	// The button's own class and size too: React writes the whole attribute whenever they change.
	return createElement('button', {
		type: 'button',
		...rest,
		ref: host,
		className: className ? `liquid-glass-button ${className}` : 'liquid-glass-button',
		'data-size': size === 'large' ? 'large' : undefined
	});
});
