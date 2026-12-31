import type { BaseShape, Geometry } from '../shape';

export interface RectangleGeometry extends Geometry {

  x: number;

  y: number;

  w: number;

  h: number;

  /** Rotation in radians, around the box center. */
  rot?: number;

}

export interface Rectangle extends BaseShape {

  type: 'RECTANGLE';

  geometry: RectangleGeometry;

}