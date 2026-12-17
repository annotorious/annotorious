import { distance, registerShapeUtil, type ShapeUtil } from '../shape-utils';
import type { Point } from './point';

export const PointUtil: ShapeUtil<Point> = {
  area: (_: Point): number => 0,

  intersects: (point: Point, x: number, y: number, buffer: number = 2): boolean =>
    distance([point.geometry.x, point.geometry.y], [x, y]) <= buffer
}

registerShapeUtil('POINT', PointUtil);