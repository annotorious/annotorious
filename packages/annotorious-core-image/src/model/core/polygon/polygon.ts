import type { Geometry } from '../shape';

export interface PolygonGeometry extends Geometry {

  points: [number, number][];
  
}

export interface Polygon {

  type: 'POLYGON';

  geometry: PolygonGeometry;

}