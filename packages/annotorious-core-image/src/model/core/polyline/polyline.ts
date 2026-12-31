import type { BaseShape, Geometry } from '../shape';

export interface PolylineGeometry extends Geometry {

  points: PolylinePoint[];

  closed?: boolean;

}

export interface Polyline extends BaseShape {

  type: 'POLYLINE';

  geometry: PolylineGeometry;

}

export interface PolylinePoint {

  type: 'CORNER' | 'CURVE';

  point: [number, number];

  inHandle?: [number, number];

  outHandle?: [number, number];

  locked?: boolean;

}