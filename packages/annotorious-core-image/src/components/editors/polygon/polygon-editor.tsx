import type { MultiPolygonElement, Polygon, Shape } from '../../../model';
import type { EditorImplementationProps } from '../editor-mount';
import { RingsEditor } from './rings-editor';

const asPolygon = (shape: Shape): Polygon => {
  if (shape.type !== 'POLYGON')
    throw new Error('Polygon editor requires a polygon shape');
  return shape;
}

// A polygon is a single element, with a single ring
const getElements = (shape: Shape): MultiPolygonElement[] => {
  const { points, bounds } = asPolygon(shape).geometry;
  return [{ rings: [{ points }], bounds }];
}

const setElements = (shape: Shape, elements: MultiPolygonElement[]): Polygon => {
  const polygon = asPolygon(shape);

  const { rings, bounds } = elements[0]!;
  const { points } = rings[0]!;

  return { ...polygon, geometry: { ...polygon.geometry, points, bounds } };
}

export const PolygonEditor = (props: EditorImplementationProps) => (
  <RingsEditor {...props} fillRule="nonzero" getElements={getElements} setElements={setElements} />
)
