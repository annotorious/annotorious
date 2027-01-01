import {
  approximateAsPolygon,
  computePolygonArea,
  multipolygonElementToPath,
  pointsToSVGPath,
  rotateRectangle,
  type EllipseGeometry,
  type Shape
} from '@annotorious/core-image';

export type Point = [number, number];

/** The outer border of a shape, or of one polygon of a multipolygon **/
export interface Outline {

  points: Point[];

  closed: boolean;

}

const ELLIPSE_SEGMENTS = 48;

const getEllipsePoints = ({ cx, cy, rx, ry }: EllipseGeometry): Point[] =>
  Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => {
    const angle = 2 * Math.PI * i / ELLIPSE_SEGMENTS;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });

/** The outlines of a shape in image coordinates, largest first. Without the holes of multipolygons. **/
export const getOutlines = (shape: Shape): Outline[] => {
  switch (shape.type) {
    case 'POINT':
      return [{ points: [[shape.geometry.x, shape.geometry.y]], closed: false }];

    case 'RECTANGLE': {
      const { x, y, w, h, rot } = shape.geometry;
      return [{ points: rotateRectangle(x, y, w, h, rot), closed: true }];
    }

    case 'ELLIPSE':
      return [{ points: getEllipsePoints(shape.geometry), closed: true }];

    case 'POLYGON':
      return [{ points: shape.geometry.points, closed: true }];

    case 'POLYLINE': {
      const { points, closed = false } = shape.geometry;
      return [{ points: approximateAsPolygon(points, closed), closed }];
    }

    case 'MULTIPOLYGON':
      return shape.geometry.polygons
        .map(({ rings }) => ({ points: rings[0]?.points ?? [], closed: true }))
        .sort((a, b) => computePolygonArea(b.points) - computePolygonArea(a.points));
  }
}

/** SVG path for the outlines of a shape, including the holes of multipolygons **/
export const getOutlinePath = (shape: Shape): string => shape.type === 'MULTIPOLYGON'
  ? shape.geometry.polygons.map(multipolygonElementToPath).join(' ')
  : getOutlines(shape).map(({ points, closed }) => pointsToSVGPath(points, closed)).join(' ');

/** Same distance as in the rectangle editor, in screen pixels **/
const ROTATION_HANDLE_OFFSET = 20;

/** The editor's rotation handle, for a rectangle outline in screen coordinates **/
export const getRotationHandle = ({ points }: Outline): Point | undefined => {
  const [a, b, c] = points;
  if (!a || !b || !c) return undefined;

  // Extends the line from the center through the middle of the top edge
  const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [dx, dy] = [b[0] - c[0], b[1] - c[1]];
  const length = Math.hypot(dx, dy);

  return length === 0 ? undefined : [
    x + ROTATION_HANDLE_OFFSET * dx / length,
    y + ROTATION_HANDLE_OFFSET * dy / length
  ];
}
