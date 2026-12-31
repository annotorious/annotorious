import type { Ellipse } from './ellipse';
import type { MultiPolygon } from './multi-polygon';
import type { Point } from './point';
import type { Polygon } from './polygon/polygon';
import type { Polyline } from './polyline';
import type { Rectangle } from './rectangle';

export interface Bounds {

  minX: number;

  minY: number;

  maxX: number;

  maxY: number;

}

export interface Geometry {

  bounds: Bounds;

}

/** Common to all shapes **/
export interface BaseShape {

  /**
   * Optional: a label for how this shape would like to be edited, e.g. 'line'.
   * Shape editors can claim it through their match function. If none does, the
   * shape gets the regular editor for its `type`. Editors should keep this field
   * when they change a shape.
   */
  editAs?: string;

}

export type Shape = 
  | Ellipse 
  | MultiPolygon
  | Point
  | Polygon
  | Polyline
  | Rectangle;

export type ShapeType = Shape['type'];

export type ShapeOf<T extends ShapeType> = Extract<Shape, { type: T }>;