import simplify from 'simplify-js';
import type { Bounds, Shape, ShapeOf, ShapeType } from './shape';

export interface ShapeUtil<TShape extends Shape> {

  area: (shape: TShape) => number;

  intersects: (shape: TShape, x: number, y: number, buffer?: number) => boolean;

  /** The shape's characteristic points (corners, vertices) other shapes can snap to. **/
  vertices?: (shape: TShape) => [number, number][];

}

const shapeUtils: Partial<{ [T in ShapeType]: ShapeUtil<ShapeOf<T>> }> = {};

/**
 * Registers a new ShapeUtil for a given shape type.
 */
export const registerShapeUtil = <T extends ShapeType>(
  type: T,
  util: ShapeUtil<ShapeOf<T>>
) => {
  (shapeUtils as Record<ShapeType, ShapeUtil<Shape> | undefined>)[type] =
    util as ShapeUtil<Shape>;
}

/**
 * Computes the area of the given shape. Delegates to the corresponding ShapeUtil.
 * @param shape the shape
 */
export const computeArea = (shape: Shape): number => {
  const util = shapeUtils[shape.type] as ShapeUtil<typeof shape> | undefined;
  return util ? util.area(shape) : 0;
}

/**
 * Tests if the given shape intersects the given point. Delegates to
 * the corresponding ShapeUtil.
 * @param shape the shape
 * @param x point x coord
 * @param y point y coord
 * @param buffer optional buffer around the point to consider as intersection
 * @returns true if shape and point intersect
 */
export const intersects = (
  shape: Shape,
  x: number,
  y: number,
  buffer = 0
): boolean => {
  const util = shapeUtils[shape.type] as ShapeUtil<typeof shape> | undefined;
  return util ? util.intersects(shape, x, y, buffer) : false;
}

/**
 * Returns the characteristic points (corners, vertices) of the given shape.
 * Delegates to the corresponding ShapeUtil.
 * @param shape the shape
 * @returns the vertices, or an empty list if the shape type defines none
 */
export const getVertices = (shape: Shape): [number, number][] => {
  const util = shapeUtils[shape.type] as ShapeUtil<typeof shape> | undefined;
  return util?.vertices ? util.vertices(shape) : [];
}

/**
 * Computes Bounds from a given list of points.
 * @param points the points
 * @returns the Bounds
 */
export const boundsFromPoints = (points: Array<[number, number]>): Bounds => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  points.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  return { minX, minY, maxX, maxY };
}

/**
 * Computes the union of the given Bounds, i.e. the smallest Bounds containing all of them.
 * @param bounds the Bounds to merge
 * @returns the union
 * @throws if the list is empty
 */
export const unionBounds = (bounds: Bounds[]): Bounds => {
  return bounds.reduce((union, b) => ({
    minX: Math.min(union.minX, b.minX),
    minY: Math.min(union.minY, b.minY),
    maxX: Math.max(union.maxX, b.maxX),
    maxY: Math.max(union.maxY, b.maxY)
  }));
}

/**
 * Rotates a point around a center by the given angle (in rad)
 */
export const rotatePoint = (
  point: [number, number],
  center: [number, number],
  angle: number
): [number, number] => {
  const [px, py] = point;
  const [cx, cy] = center;
  
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const dx = px - cx;
  const dy = py - cy;

  return [
    cx + dx * cos - dy * sin,
    cy + dx * sin + dy * cos
  ];
}

/**
 * Gets the four corner points of a rotated rectangle in world space
 */
export const rotateRectangle = (
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number = 0
): [[number, number], [number, number], [number, number], [number, number]] => {
  const corners: [number, number][] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h]
  ];

  const center: [number, number] = [x + w / 2, y + h / 2];

  return corners.map(corner => 
    rotatePoint(corner, center, rot)) as [[number, number], [number, number], [number, number], [number, number]];
}

/**
 * Helper to convert { minX, minY, maxX, maxY } bounds to { x, y, w, h }
 * @param bounds the bounds
 * @param buffer optional buffer to extend the XYWH 
 * @returns the { x, y, w, h } object
 */
export const boundsToXYWH = (bounds: Bounds, buffer: number = 0) => {
  const { minX, minY, maxX, maxY } = bounds;
  return {
    x: minX - buffer,
    y: minY - buffer,
    w: maxX - minX + 2 * buffer,
    h: maxY - minY + 2 * buffer
  }
}

/**
 * Computes distance between two points.
 * @param a the first point
 * @param b the second point
 * @returns distance
 */
export const distance = (a: [number, number], b: [number, number]): number => {
  const dx = Math.abs(b[0] - a[0]);
  const dy = Math.abs(b[1] - a[1]);

  return Math.sqrt(Math.pow(dx, 2) + Math.pow(dy, 2));
}

/**
 * Computes the area of the polygon with the given vertices.
 * @param points the vertices
 * @returns the area
 */
export const computePolygonArea = (points: [number, number][]): number => {
  let area = 0;
  let j = points.length - 1;
  let previous = points.at(-1);

  if (!previous) return 0; // empty polygon

  for (const current of points) {
    area += (previous[0] + current[0]) * (previous[1] - current[1]);
    previous = current;
  }

  return Math.abs(0.5 * area);
}

/**
 * Tests if the given polygon contains the given x/y point 
 * @param points the polygon vertices
 * @param x test point x coordinate
 * @param y test point y coordinate
 * @returns true if the point is inside the polygon
 */
export const isPointInPolygon = (points: [number, number][], x: number, y: number): boolean => {
  // Based on https://wrf.ecse.rpi.edu/Research/Short_Notes/pnpoly.html/pnpoly.html
  let inside = false;
  let previous = points.at(-1);

  if (!previous) return false; // empty polygon

  for (const current of points) {
    const [xi, yi] = current;
    const [xj, yj] = previous;
  
    const intersect = yi > y != yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) inside = !inside;
    previous = current;
  }

  return inside;
}

/**
 * Apply polygon simplification to the given list of points
 * @param points the points
 * @param tolerance simplification tolerance (default = 1)
 * @returns simplified list of points
 */
export const simplifyPoints = (points: [number, number][], tolerance = 1): [number, number][] => {
  const mapped = points.map(([x, y]) => ({ x, y }));
  return simplify(mapped, tolerance, true).map(pt => [pt.x, pt.y]);
}

/**
 * Convertes the given points to an (open or closed) SVG path `d` string
 * @param points the points
 * @param close whether the path should be open or closed (= default)
 * @returns the SVG path `d` string
 */
export const pointsToSVGPath = (points: [number, number][], close: boolean = true): string => {
  let d = 'M ';

  points.forEach(([x, y], idx) => {
    if (idx === 0) {
      // First point after the M command
      d += `${x},${y}`;
    } else {
      d += ` L ${x},${y}`;
    }
  });

  if (close)
    d += ' Z';

  return d;
}