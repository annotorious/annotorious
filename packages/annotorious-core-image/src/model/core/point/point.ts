import type { BaseShape, Geometry } from '../shape';

export interface PointGeometry extends Geometry {

  x: number;

  y: number;

}

export interface Point extends BaseShape {

  type: 'POINT';

  geometry: PointGeometry;

}