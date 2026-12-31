import type { EditorImplementationProps } from '../editor-mount';
import { RingsEditor } from '../polygon/rings-editor';
import { 
  boundsFromMultiPolygonElements, 
  type MultiPolygon, 
  type MultiPolygonElement, 
  type Shape 
} from '../../../model';

const asMultiPolygon = (shape: Shape): MultiPolygon => {
  if (shape.type !== 'MULTIPOLYGON')
    throw new Error('MultiPolygon editor requires a multipolygon shape');
  return shape;
}

const getElements = (shape: Shape): MultiPolygonElement[] => 
  asMultiPolygon(shape).geometry.polygons;

const setElements = (shape: Shape, polygons: MultiPolygonElement[]): MultiPolygon => {
  const multiPolygon = asMultiPolygon(shape);
  const bounds = boundsFromMultiPolygonElements(polygons);

  return { ...multiPolygon, geometry: { ...multiPolygon.geometry, polygons, bounds } };
}

export const MultiPolygonEditor = (props: EditorImplementationProps) => (
  <RingsEditor {...props} fillRule="evenodd" getElements={getElements} setElements={setElements} />
)
