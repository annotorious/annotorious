import type { Bounds, RuntimeImageAnnotationTarget } from '../model';
import type { SnapContext, Snapper, Vec2 } from './snapper';

/**
 * What tools and editors receive: a Snapper bound to the current
 * viewport, annotations and modifier key state. Snapping is
 * inactive if the host has no snapper configured, or the user
 * holds the bypass key.
 */
export interface SnapHelper {

  /** Snaps a single point. Returns the point unchanged if it does not snap. **/
  point(point: Vec2): Vec2;

  /**
   * Returns the offset that snaps the best-matching of the given points,
   * which move together. Returns [0, 0] if no point snaps.
   */
  offset(points: Vec2[]): Vec2;

}

/** A SnapHelper that never snaps. **/
export const NoSnap: SnapHelper = {
  point: point => point,
  offset: () => [0, 0]
}

export interface SnapHelperOptions {

  snapper: () => Snapper | undefined;

  viewportScale: () => number;

  /** The annotations on the current image that may serve as snap targets. **/
  getIntersecting?: ((bounds: Bounds) => RuntimeImageAnnotationTarget[]) | undefined;

  /** ID of an annotation to exclude from snap targets, i.e. the one being edited. **/
  exclude?: () => string | undefined;

  /** Snapping is suspended while this returns false. **/
  enabled?: () => boolean;

}

export const createSnapHelper = (opts: SnapHelperOptions): SnapHelper => {
  const context = (): SnapContext => ({
    viewportScale: opts.viewportScale(),
    getIntersecting: bounds => {
      const targets = opts.getIntersecting?.(bounds) ?? [];
      const excluded = opts.exclude?.();
      return excluded === undefined
        ? targets
        : targets.filter(target => target.annotationId !== excluded);
    }
  });

  const offset = (points: Vec2[]): Vec2 => {
    const snapper = opts.snapper();
    if (!snapper || points.length === 0 || opts.enabled?.() === false) return [0, 0];
    return snapper.snap(points, context()) ?? [0, 0];
  }

  const point = (point: Vec2): Vec2 => {
    const [dx, dy] = offset([point]);
    return [point[0] + dx, point[1] + dy];
  }

  return { point, offset };
}
