import { getVertices } from '../model';
import { createPointSnapper, type Snapper, type Vec2 } from './snapper';

export interface VertexSnapperOptions {

  /** Snap distance in screen pixels. @default 10 **/
  threshold?: number;

}

/**
 * Snaps points to the nearest vertex (polygon vertex, rectangle
 * corner, point, etc.) of another annotation, if it is within the
 * threshold distance.
 */
export const createVertexSnapper = ({ threshold = 10 }: VertexSnapperOptions = {}): Snapper =>
  createPointSnapper(([x, y], ctx) => {
    const t = threshold / ctx.viewportScale;

    const candidates = ctx.getIntersecting({
      minX: x - t,
      minY: y - t,
      maxX: x + t,
      maxY: y + t
    });

    let closest: Vec2 | undefined;
    let closestDistance = t;

    for (const { selector } of candidates) {
      for (const vertex of getVertices(selector)) {
        const distance = Math.hypot(vertex[0] - x, vertex[1] - y);
        if (distance <= closestDistance) {
          closest = vertex;
          closestDistance = distance;
        }
      }
    }

    return closest ? [closest[0], closest[1]] : undefined;
  });
