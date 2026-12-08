/**
 * The tab bar's engine in a worker: it draws to the page's canvas from here
 * (`OffscreenCanvas`), so its frames do not wait for the page's thread.
 */
import { createEngine, type Engine, type Inbound, type Outbound } from './engine.ts';

/** The first message hands over the canvas; the rest are the engine's own. */
export type ToWorker = Inbound | { type: 'canvas'; canvas: OffscreenCanvas };
/** The worker answers the canvas by saying whether it can draw on it. */
export type FromWorker = Outbound | { type: 'ready'; drawing: boolean };

const post = (message: FromWorker) => self.postMessage(message);
let engine: Engine | null = null;

self.onmessage = ({ data: message }: MessageEvent<ToWorker>) => {
	if (message.type === 'canvas') {
		engine = createEngine(message.canvas, post);
		post({ type: 'ready', drawing: engine.drawing });
	} else engine?.receive(message);
};
