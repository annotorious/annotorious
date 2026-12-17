import type { Geometry } from '../shape';

export interface PointGeometry extends Geometry {

  x: number;

  y: number;

}

export interface Point {

  type: 'POINT';

  geometry: PointGeometry;

}