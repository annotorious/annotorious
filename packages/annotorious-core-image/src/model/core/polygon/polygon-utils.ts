import type { Polygon } from './polygon';
import { 
  boundsFromPoints,
  computePolygonArea, 
  isPointInPolygon, 
  registerShapeUtil, 
  simplifyPoints, 
  type ShapeUtil 
} from '../shape-utils';

const PolygonUtil: ShapeUtil<Polygon> = {
  area: (polygon: Polygon): number => {
    const points = polygon.geometry.points as [number, number][];
    return computePolygonArea(points);
  },

  intersects: (polygon: Polygon, x: number, y: number): boolean => {
    const points = polygon.geometry.points as [number, number][];
    return isPointInPolygon(points, x, y);
  },

  vertices: (polygon: Polygon): [number, number][] => polygon.geometry.points
}

export const simplifyPolygon = (polygon: Polygon, tolerance = 1): Polygon => {
  const points = simplifyPoints(polygon.geometry.points, tolerance);
  const bounds = boundsFromPoints(points);

  return {
    ...polygon,
    geometry: {
      ...polygon.geometry,
      bounds,
      points
    }
  }
}

registerShapeUtil('POLYGON', PolygonUtil);