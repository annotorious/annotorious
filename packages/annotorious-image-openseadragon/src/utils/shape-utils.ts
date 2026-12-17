import type { Bounds, Shape } from '@annotorious/core-image';
import {
  approximateAsPolygon,
  intersects,
  rotateRectangle
} from '@annotorious/core-image';

type Point = [number, number];

/** A drawable part of a shape: filled polygon (rings) and/or its outline paths. */
export interface ShapePart {

  polygon?: Point[][];

  paths: Point[][];

}

const pointInRect = ([x, y]: Point, width: number, height: number) =>
  x >= 0 && x <= width && y >= 0 && y <= height;

const segmentIntersectsRect = (a: Point, b: Point, width: number, height: number) => {
  let min = 0;
  let max = 1;
  const axes: [number, number, number][] = [
    [a[0], b[0], width],
    [a[1], b[1], height]
  ];
  for (const [start, end, limit] of axes) {
    const delta = end - start;
    if (delta === 0) {
      if (start < 0 || start > limit) return false;
    } else {
      const t0 = -start / delta;
      const t1 = (limit - start) / delta;
      min = Math.max(min, Math.min(t0, t1));
      max = Math.min(max, Math.max(t0, t1));
      if (min > max) return false;
    }
  }
  return true;
};

const pathIntersectsRect = (
  points: Point[],
  closed: boolean,
  width: number,
  height: number
) => {
  if (points.some(point => pointInRect(point, width, height))) return true;
  for (let i = 1; i < points.length; i++) {
    if (segmentIntersectsRect(points[i - 1]!, points[i]!, width, height)) return true;
  }
  return closed && points.length > 1 &&
    segmentIntersectsRect(points[points.length - 1]!, points[0]!, width, height);
};

export const shapeIntersectsRect = (shape: Shape, width: number, height: number): boolean => {
  const { minX, minY, maxX, maxY } = shape.geometry.bounds;
  if (maxX < 0 || maxY < 0 || minX > width || minY > height) return false;

  if (shape.type === 'POINT')
    return pointInRect([shape.geometry.x, shape.geometry.y], width, height);

  if (shape.type === 'ELLIPSE') {
    const { cx, cy, rx, ry } = shape.geometry;
    if (rx === 0)
      return segmentIntersectsRect([cx, cy - ry], [cx, cy + ry], width, height);
    if (ry === 0)
      return segmentIntersectsRect([cx - rx, cy], [cx + rx, cy], width, height);
    const dx = (Math.max(0, Math.min(width, cx)) - cx) / rx;
    const dy = (Math.max(0, Math.min(height, cy)) - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }

  let paths: Point[][];
  let closed = true;
  switch (shape.type) {
    case 'RECTANGLE': {
      const { x, y, w, h, rot } = shape.geometry;
      paths = [rotateRectangle(x, y, w, h, rot)];
      break;
    }
    case 'POLYGON':
      paths = [shape.geometry.points];
      break;
    case 'MULTIPOLYGON':
      paths = shape.geometry.polygons.flatMap(polygon => polygon.rings.map(ring => ring.points));
      break;
    case 'POLYLINE':
      closed = Boolean(shape.geometry.closed);
      paths = [approximateAsPolygon(shape.geometry.points, closed)];
      break;
  }

  if (paths.some(path => pathIntersectsRect(path, closed, width, height))) return true;
  return closed && ([[0, 0], [width, 0], [width, height], [0, height]] as Point[])
    .some(([x, y]) => intersects(shape, x, y));
};

export const transformShape = (shape: Shape, origin: Point, scale: number): Shape => {
  const point = ([x, y]: Point): Point => [origin[0] + x * scale, origin[1] + y * scale];
  const bounds = ({ minX, minY, maxX, maxY }: Bounds): Bounds => ({
    minX: origin[0] + minX * scale,
    minY: origin[1] + minY * scale,
    maxX: origin[0] + maxX * scale,
    maxY: origin[1] + maxY * scale
  });
  const transformedBounds = bounds(shape.geometry.bounds);

  switch (shape.type) {
    case 'POINT': {
      const [x, y] = point([shape.geometry.x, shape.geometry.y]);
      return { ...shape, geometry: { ...shape.geometry, x, y, bounds: transformedBounds } };
    }
    case 'RECTANGLE': {
      const { x, y, w, h } = shape.geometry;
      const [nextX, nextY] = point([x, y]);
      return {
        ...shape,
        geometry: {
          ...shape.geometry,
          x: nextX, y: nextY, w: w * scale, h: h * scale,
          bounds: transformedBounds
        }
      };
    }
    case 'ELLIPSE': {
      const { cx, cy, rx, ry } = shape.geometry;
      const [nextX, nextY] = point([cx, cy]);
      return {
        ...shape,
        geometry: {
          ...shape.geometry,
          cx: nextX, cy: nextY, rx: rx * scale, ry: ry * scale,
          bounds: transformedBounds
        }
      };
    }
    case 'POLYGON':
      return {
        ...shape,
        geometry: {
          ...shape.geometry,
          points: shape.geometry.points.map(point),
          bounds: transformedBounds
        }
      };
    case 'POLYLINE':
      return {
        ...shape,
        geometry: {
          ...shape.geometry,
          points: shape.geometry.points.map(vertex => ({
            ...vertex,
            point: point(vertex.point),
            ...(vertex.inHandle ? { inHandle: point(vertex.inHandle) } : {}),
            ...(vertex.outHandle ? { outHandle: point(vertex.outHandle) } : {})
          })),
          bounds: transformedBounds
        }
      };
    case 'MULTIPOLYGON':
      return {
        ...shape,
        geometry: {
          ...shape.geometry,
          polygons: shape.geometry.polygons.map(polygon => ({
            ...polygon,
            bounds: bounds(polygon.bounds),
            rings: polygon.rings.map(ring => ({ ...ring, points: ring.points.map(point) }))
          })),
          bounds: transformedBounds
        }
      };
  }
}

const rotatedRectangleCorners = (shape: Extract<Shape, { type: 'RECTANGLE' }>): Point[] => {
  const { x, y, w, h, rot = 0 } = shape.geometry;
  return rotateRectangle(x, y, w, h, rot);
}

const ellipseRing = (shape: Extract<Shape, { type: 'ELLIPSE' }>): Point[] => {
  const { cx, cy, rx, ry } = shape.geometry;
  return Array.from({ length: 48 }, (_, i) => {
    const angle = i * Math.PI * 2 / 48;
    return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry];
  });
}

const polylinePoints = (shape: Extract<Shape, { type: 'POLYLINE' }>): Point[] => {
  const { points, closed } = shape.geometry;
  if (points.length < 2) return points.map(({ point }) => point);

  const path: Point[] = [points[0]!.point];
  const segmentCount = closed ? points.length : points.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    const from = points[i]!;
    const to = points[(i + 1) % points.length]!;

    if (from.type === 'CURVE' || to.type === 'CURVE') {
      const cp1 = from.type === 'CURVE' ? from.outHandle || from.point : from.point;
      const cp2 = to.type === 'CURVE' ? to.inHandle || to.point : to.point;
      for (let step = 1; step <= 8; step++) {
        const t = step / 8;
        const u = 1 - t;
        path.push([
          u ** 3 * from.point[0] + 3 * u ** 2 * t * cp1[0] + 3 * u * t ** 2 * cp2[0] + t ** 3 * to.point[0],
          u ** 3 * from.point[1] + 3 * u ** 2 * t * cp1[1] + 3 * u * t ** 2 * cp2[1] + t ** 3 * to.point[1]
        ]);
      }
    } else {
      path.push(to.point);
    }
  }

  return path;
}

const closeRing = (ring: Point[]) =>
  ring.length > 0 ? [...ring, ring[0]!] : ring;

/** Flattens a shape to polygons and paths, in the shape's own (image) coordinates. POINT has no parts. */
export const getShapeParts = (selector: Shape): ShapePart[] => {
  if (selector.type === 'POINT')
    return [];

  if (selector.type === 'POLYLINE')
    return [{ paths: [polylinePoints(selector)] }];

  if (selector.type === 'MULTIPOLYGON')
    return selector.geometry.polygons.map(polygon => ({
      polygon: polygon.rings.map(ring => ring.points),
      paths: polygon.rings.map(ring => closeRing(ring.points))
    }));

  const ring = selector.type === 'RECTANGLE'
    ? rotatedRectangleCorners(selector)
    : selector.type === 'ELLIPSE'
      ? ellipseRing(selector)
      : selector.geometry.points;

  return [{ polygon: [ring], paths: [closeRing(ring)] }];
}


