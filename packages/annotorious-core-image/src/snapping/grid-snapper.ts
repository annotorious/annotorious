import { createPointSnapper, type Snapper, type Vec2 } from './snapper';

export interface GridSnapperOptions {

  /** Grid cell size in image pixels, either square or as [width, height]. **/
  size: number | Vec2;

  /** Grid origin in image pixels. @default [0, 0] **/
  origin?: Vec2;

}

/**
 * Snaps points to the nearest grid intersection. A grid size of 1 snaps
 * to full image pixels.
 */
export const createGridSnapper = ({ size, origin = [0, 0] }: GridSnapperOptions): Snapper => {
  const [w, h] = typeof size === 'number' ? [size, size] : size;
  const [ox, oy] = origin;

  if (!(w > 0) || !(h > 0))
    throw new Error(`Invalid grid size: ${size}`);

  return createPointSnapper(([x, y]) => [
    ox + Math.round((x - ox) / w) * w,
    oy + Math.round((y - oy) / h) * h
  ]);
}
