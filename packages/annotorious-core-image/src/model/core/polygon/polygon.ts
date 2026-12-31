import type { BaseShape, Geometry } from '../shape';

export interface PolygonGeometry extends Geometry {

  points: [number, number][];
  
}

export interface Polygon extends BaseShape {

  type: 'POLYGON';

  geometry: PolygonGeometry;

}