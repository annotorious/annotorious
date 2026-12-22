import type { 
  MultiPolygon, 
  MultiPolygonElement, 
  MultiPolygonGeometry, 
  MultiPolygonRing 
} from './multi-polygon';
import { 
  boundsFromPoints, 
  computePolygonArea, 
  isPointInPolygon, 
  pointsToSVGPath, 
  registerShapeUtil, 
  simplifyPoints, 
  type ShapeUtil 
} from '../shape-utils';

const MultiPolygonUtil: ShapeUtil<MultiPolygon> = {
  area: (multiPolygon: MultiPolygon): number => {
    const { polygons } = multiPolygon.geometry;
    
    return polygons.reduce<number>((total, element) => {
      const [exterior, ...holes] = element.rings;
      if (!exterior) return total;
      
      const exteriorArea = computePolygonArea(exterior.points);
      
      const holesArea = holes.reduce<number>((sum, hole) =>
        sum + computePolygonArea(hole.points), 0);
      
      // Add this polygon's contribution to total area
      return total + exteriorArea - holesArea;
    }, 0);
  },

  intersects: (multiPolygon: MultiPolygon, x: number, y: number): boolean => {
    const { polygons } = multiPolygon.geometry;

    return polygons.some(({ rings }) => {
      const [exterior, ...holes] = rings;
      if (!exterior) return false;
        
      return isPointInPolygon(exterior.points, x, y) &&
        !holes.some(hole => isPointInPolygon(hole.points, x, y));
    });
  },

  vertices: (multiPolygon: MultiPolygon): [number, number][] => getAllCorners(multiPolygon.geometry)
}

export const boundsFromMultiPolygonElements = (elements: MultiPolygonElement[]) => {
  // All outer points, i.e. the points of each outer ring for each element
  const outerPoints = elements.flatMap(element => element.rings[0]?.points ?? []);
  return boundsFromPoints(outerPoints);
}

export const multipolygonElementToPath = (element: MultiPolygonElement) => {
  const paths = element.rings.map(ring => pointsToSVGPath(ring.points));
  return paths.join(' ');
}

export const getAllCorners = (geom: MultiPolygonGeometry) => 
  geom.polygons.flatMap(element =>
    element.rings.flatMap(ring => ring.points));

export const simplifyMultiPolygon = (multi: MultiPolygon, tolerance = 1): MultiPolygon => {
  const polygons = multi.geometry.polygons.map(polygon => {
    const rings: MultiPolygonRing[] = polygon.rings.map(ring => {
      const points = simplifyPoints(ring.points, tolerance);
      return {
        ...ring,
        points
      }
    });

    const [exterior] = rings;
    const bounds = exterior ? boundsFromPoints(exterior.points) : polygon.bounds;

    return {
      ...polygon,
      rings,
      bounds
    }
  });

  const bounds = boundsFromMultiPolygonElements(polygons);

  return {
    ...multi,
    geometry: {
      ...multi.geometry,
      polygons,
      bounds
    }
  }
}

registerShapeUtil('MULTIPOLYGON', MultiPolygonUtil);