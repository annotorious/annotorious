import type { Bounds, RuntimeImageAnnotationTarget } from '../model';

export type Vec2 = [number, number];

/**
 * Information about the current editing situation, provided by the host
 * to every snap call. All coordinates are image coordinates.
 */
export interface SnapContext {

  /**
   * Current viewport scale (screen pixels per image pixel). Use it to
   * convert thresholds given in screen pixels into image units.
   */
  viewportScale: number;

  /**
   * Returns the annotation targets on the current image whose bounds
   * intersect the given bounds. Never includes the annotation that is
   * currently being edited.
   */
  getIntersecting(bounds: Bounds): RuntimeImageAnnotationTarget[];

}

/**
 * A Snapper adjusts the points a tool or editor is about to move.
 *
 * `points` are one or more points that move together - a single vertex
 * that is being dragged, or all vertices of a shape that is being moved.
 * The snapper picks the point that snaps best and returns the offset
 * that moves it onto its snap target. The caller applies this offset to
 * all points. Returns `undefined` if no point snaps.
 */
export interface Snapper {

  snap(points: Vec2[], ctx: SnapContext): Vec2 | undefined;

}

/**
 * Creates a Snapper from a function that snaps an individual point.
 * For multiple points, the snapper picks the point closest to its
 * snap target.
 *
 * @param snapPoint returns the snapped position of the point, or
 * undefined if the point does not snap
 */
export const createPointSnapper = (
  snapPoint: (point: Vec2, ctx: SnapContext) => Vec2 | undefined
): Snapper => ({
  snap: (points, ctx) => {
    let best: Vec2 | undefined;
    let bestDistance = Infinity;

    for (const point of points) {
      const snapped = snapPoint(point, ctx);
      if (!snapped) continue;

      const offset: Vec2 = [snapped[0] - point[0], snapped[1] - point[1]];
      const distance = Math.hypot(offset[0], offset[1]);

      if (distance < bestDistance) {
        best = offset;
        bestDistance = distance;
      }
    }

    return best;
  }
});

/**
 * Combines multiple snappers in order of priority: the first snapper
 * that snaps wins. E.g. `composeSnappers(vertexSnapper, gridSnapper)`
 * snaps to nearby vertices and falls back to the grid otherwise.
 */
export const composeSnappers = (...snappers: Snapper[]): Snapper => ({
  snap: (points, ctx) => {
    for (const snapper of snappers) {
      const offset = snapper.snap(points, ctx);
      if (offset) return offset;
    }
  }
});
