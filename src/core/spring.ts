/**
 * A damped spring, stepped exactly: the value after `dt` seconds is worked
 * out from the spring's own equation, not added up in small steps, so the
 * motion is the same at 60 frames a second, at 120, and when a frame is
 * late.
 *
 * Springs are given as Apple gives them: `response` (seconds, the period of
 * the undamped spring) and `damping` (1 does not overshoot, less does).
 */
export type Spring = { response: number; damping: number };

export type Moving = { value: number; velocity: number };

/** Moves `state` toward `target` for `dt` seconds, in place. */
export function step(state: Moving, target: number, spring: Spring, dt: number): void {
	if (dt <= 0) return;
	const omega = (2 * Math.PI) / spring.response;
	const zeta = spring.damping;
	const x = state.value - target;
	const v = state.velocity;
	if (zeta < 1) {
		const damped = omega * Math.sqrt(1 - zeta * zeta);
		const decay = Math.exp(-zeta * omega * dt);
		const cos = Math.cos(damped * dt);
		const sin = Math.sin(damped * dt);
		const b = (v + zeta * omega * x) / damped;
		state.value = target + decay * (x * cos + b * sin);
		state.velocity =
			decay * ((b * damped - zeta * omega * x) * cos - (x * damped + zeta * omega * b) * sin);
	} else {
		// Critically damped (more damping than that is treated as critical).
		const decay = Math.exp(-omega * dt);
		const b = v + omega * x;
		state.value = target + decay * (x + b * dt);
		state.velocity = decay * (b - omega * (x + b * dt));
	}
}

/** Whether a spring has come to rest at its target, near enough to stop drawing. */
export function resting(state: Moving, target: number, within: number): boolean {
	return Math.abs(state.value - target) < within && Math.abs(state.velocity) < within * 20;
}
