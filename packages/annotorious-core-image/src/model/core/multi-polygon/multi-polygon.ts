import type { Bounds, Geometry } from '../shape';

export interface MultiPolygonGeometry extends Geometry {

  // Each polygon is an array of rings–outer boundardy + holes
  polygons: MultiPolygonElement[];
  
}

export interface MultiPolygon {

  type: 'MULTIPOLYGON';

  geometry: MultiPolygonGeometry;

}

export interface MultiPolygonElement {

  rings: MultiPolygonRing[];

  bounds: Bounds;

}

export interface MultiPolygonRing {

  points: [number, number][];

}