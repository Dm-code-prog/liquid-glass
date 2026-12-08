/**
 * What every piece of Liquid Glass is made of, for building one more: a
 * copy of the page behind the glass, WebGL set up to draw it, frosting,
 * the shapes Apple cuts glass to, exact springs.
 */
export { brightness, paintBackdrop, type Context2D } from './backdrop.ts';
export { rgb, transparent, type Rgb } from './colour.ts';
export { createFrost, type Frost } from './frost.ts';
export { createSurface, type Picture, type Program, type Surface } from './gl.ts';
export { BLURRED, LUMA, SHAPES } from './glsl.ts';
export { resting, step, type Moving, type Spring } from './spring.ts';
export { adopt } from './style.ts';
export { watchPage } from './watch.ts';
