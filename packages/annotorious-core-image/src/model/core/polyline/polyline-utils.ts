import type { Polyline, PolylineGeometry, PolylinePoint } from './polyline';
import { 
  computePolygonArea, 
  isPointInPolygon, 
  registerShapeUtil, 
  type ShapeUtil 
} from '../shape-utils';

// How many straight segments to use for curve approximation
const CURVE_APPROX_SEGMENTS = 20;

const PolylineUtil: ShapeUtil<Polyline> = {
  area: (polyline: Polyline): number => {
    const geom = polyline.geometry;
    
    if (!geom.closed || geom.points.length < 2)
      return 0;

    const points = approximateAsPolygon(geom.points, geom.closed);
    return computePolygonArea(points);
  },

  intersects: (polyline: Polyline, x: number, y: number, buffer: number = 2): boolean => {
    const geom = polyline.geometry;
    
    if (geom.closed) {
      const points = approximateAsPolygon(geom.points, geom.closed);
      return isPointInPolygon(points, x, y);
    } else {
      return isPointNearPath(geom, [x, y], buffer);
    }
  },

  vertices: (polyline: Polyline): [number, number][] => polyline.geometry.points.map(p => p.point)
}

/**
 * Approximates a (possibly curved) polyline as a polygon.
 * @param vertices the vertices
 * @param closed whether the polygon is closed or open (default)
 * @returns the approximate polygon points
 */
export const approximateAsPolygon = (vertices: PolylinePoint[], closed = false): [number, number][] => {
  const points: [number, number][] = [];

  for (const [i, current] of vertices.entries()) {
    points.push(current.point);

    // Last vertex only connects back to the first if the shape is closed
    const next = vertices[i + 1] ?? (closed ? vertices[0] : undefined);
    if (!next) continue;

    points.push(...approximateSegment(current, next).slice(1, -1));
  }
  
  return points;
}

const approximateSegment = (from: PolylinePoint, to: PolylinePoint): [number, number][] => {
  if (from.type !== 'CURVE' && to.type !== 'CURVE') return [from.point, to.point];

  return approximateBezierCurve(
    from.point,
    from.type === 'CURVE' ? from.outHandle || from.point : from.point,
    to.type === 'CURVE' ? to.inHandle || to.point : to.point,
    to.point,
    CURVE_APPROX_SEGMENTS
  );
}

const approximateBezierCurve = (
  p0: [number, number], 
  p1: [number, number], 
  p2: [number, number], 
  p3: [number, number], 
  segments: number = CURVE_APPROX_SEGMENTS
): [number, number][] => {
  const points: [number, number][] = [];
  
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;

    const x = Math.pow(1 - t, 3) * p0[0] + 
      3 * Math.pow(1 - t, 2) * t * p1[0] + 
      3 * (1 - t) * Math.pow(t, 2) * p2[0] + 
      Math.pow(t, 3) * p3[0];

    const y = Math.pow(1 - t, 3) * p0[1] + 
      3 * Math.pow(1 - t, 2) * t * p1[1] + 
      3 * (1 - t) * Math.pow(t, 2) * p2[1] + 
      Math.pow(t, 3) * p3[1];

    points.push([x, y]);
  }
  
  return points;
}

const isPointNearPath = (geom: PolylineGeometry, point: [number, number], buffer: number): boolean => {  
  let current = geom.points[0];
  if (!current) return false;

  for (const next of geom.points.slice(1)) {
    const path = approximateSegment(current, next);

    let start = path[0];
    for (const end of path.slice(1)) {
      if (start && distanceToLineSegment(point, start, end) <= buffer) return true;
      start = end;
    }

    current = next;
  }
  
  return false;
}

const distanceToLineSegment = (
  point: [number, number], 
  lineStart: [number, number], 
  lineEnd: [number, number]
): number => {
  const [px, py] = point;
  const [x1, y1] = lineStart;
  const [x2, y2] = lineEnd;
  
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.sqrt(dx * dx + dy * dy);
  
  if (length === 0) {
    // Line segment is a point
    return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
  }
  
  // Calculate the projection parameter t to see where the perpendicular falls
  const t = ((px - x1) * dx + (py - y1) * dy) / (length * length);
  
  if (t <= 0) {
    // Closest point is the start of the segment
    return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
  } else if (t >= 1) {
    // Closest point is the end of the segment
    return Math.sqrt((px - x2) * (px - x2) + (py - y2) * (py - y2));
  } else {
    // Closest point is on the segment - use the exact line distance formula
    const area = Math.abs(((y2 - y1) * px) - ((x2 - x1) * py) + (x2 * y1) - (y2 * x1));
    return area / length;
  }
}

export const computeSVGPath = (geom: PolylineGeometry) => {
  const toCurveCommand = (from: PolylinePoint, to: PolylinePoint): string => {
    const cp1 = from.type === 'CURVE' ? from.outHandle || from.point : from.point;
    const cp2 = to.type === 'CURVE' ? to.inHandle || to.point : to.point;

    return `C ${cp1[0]} ${cp1[1]} ${cp2[0]} ${cp2[1]} ${to.point[0]} ${to.point[1]}`;
  }

  const first = geom.points[0];
  if (!first) return '';

  const pathCommands = [`M ${first.point[0]} ${first.point[1]}`];
  let previous = first;

  for (const current of geom.points.slice(1)) {
    if (previous.type === 'CURVE' || current.type === 'CURVE') {
      pathCommands.push(toCurveCommand(previous, current));
    } else {
      pathCommands.push(`L ${current.point[0]} ${current.point[1]}`);
    }
    previous = current;
  }

  if (geom.closed) {
    // After the loop, `previous` is the last point
    if (previous.type === 'CURVE' || first.type === 'CURVE') {
      pathCommands.push(toCurveCommand(previous, first));
    }
    pathCommands.push('Z');
  }
  
  return pathCommands.join(' ');
}

registerShapeUtil('POLYLINE', PolylineUtil);