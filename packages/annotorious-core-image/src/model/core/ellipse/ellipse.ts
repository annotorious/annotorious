import type { BaseShape, Geometry } from '../shape';

export interface EllipseGeometry extends Geometry {

  cx: number;

  cy: number;

  rx: number;

  ry: number;
  
}

export interface Ellipse extends BaseShape {

  type: 'ELLIPSE';

  geometry: EllipseGeometry;

}

