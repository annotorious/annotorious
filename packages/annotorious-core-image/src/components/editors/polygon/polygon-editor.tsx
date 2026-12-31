import { boundsFromPoints, type Polygon, type Shape } from '../../../model';
import type { EditorImplementationProps } from '../editor-mount';
import { RingsEditor, type Rings } from './rings-editor';

const asPolygon = (shape: Shape): Polygon => {
  if (shape.type !== 'POLYGON')
    throw new Error('Polygon editor requires a polygon shape');
  return shape;
}

// A polygon is a single element, with a single ring
const getRings = (shape: Shape): Rings[] => [[asPolygon(shape).geometry.points]];

const setRings = (shape: Shape, updated: Rings[]): Polygon => {
  const polygon = asPolygon(shape);
  const points = updated[0]?.[0] ?? [];

  return {
    ...polygon,
    geometry: {
      ...polygon.geometry,
      points,
      bounds: boundsFromPoints(points)
    }
  };
}

export const PolygonEditor = (props: EditorImplementationProps) => (
  <RingsEditor {...props} fillRule="nonzero" getRings={getRings} setRings={setRings} />
)
