import { 
  boundsFromMultiPolygonElements, 
  boundsFromPoints, 
  type MultiPolygon, 
  type MultiPolygonElement, 
  type Shape 
} from '../../../model';
import type { EditorImplementationProps } from '../editor-mount';
import { RingsEditor, type Rings } from '../polygon/rings-editor';

const asMultiPolygon = (shape: Shape): MultiPolygon => {
  if (shape.type !== 'MULTIPOLYGON')
    throw new Error('MultiPolygon editor requires a multipolygon shape');
  return shape;
}

const getRings = (shape: Shape): Rings[] =>
  asMultiPolygon(shape).geometry.polygons.map(({ rings }) => rings.map(ring => ring.points));

const setRings = (shape: Shape, updated: Rings[]): MultiPolygon => {
  const multiPolygon = asMultiPolygon(shape);

  const polygons: MultiPolygonElement[] = updated.map(rings => ({
    rings: rings.map(points => ({ points })),
    bounds: boundsFromPoints(rings[0] ?? [])
  }));

  return {
    ...multiPolygon,
    geometry: {
      ...multiPolygon.geometry,
      polygons,
      bounds: boundsFromMultiPolygonElements(polygons)
    }
  };
}

export const MultiPolygonEditor = (props: EditorImplementationProps) => (
  <RingsEditor {...props} fillRule="evenodd" getRings={getRings} setRings={setRings} />
)
