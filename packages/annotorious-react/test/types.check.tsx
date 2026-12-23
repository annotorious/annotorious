// Compile-time checks only (tsc includes this file, vitest doesn't run it:
// the OpenSeadragon entry can't be imported in a plain Node environment).
import type OpenSeadragon from 'openseadragon';
import { Annotorious, useLifecycleEvent, type ImageAnnotationLike } from './types.check.fixtures';
import { 
  OpenSeadragonAnnotationLayer, 
  OpenSeadragonViewer, 
  type ImageAnnotation 
} from '../src/openseadragon';

declare const viewer: OpenSeadragon.Viewer;
declare const annotations: ImageAnnotation[];
declare const setAnnotations: (a: ImageAnnotation[]) => void;

export const Uncontrolled = () => (
  <Annotorious>
    <OpenSeadragonViewer options={{ tileSources: 'image.dzi' }} className="viewer">
      <OpenSeadragonAnnotationLayer 
        tool="polygon" 
        drawingEnabled
        defaultAnnotations={annotations}
        onCreateAnnotation={a => console.log(a.target.selector)} />
    </OpenSeadragonViewer>
  </Annotorious>
);

export const Controlled = () => (
  <Annotorious>
    <OpenSeadragonViewer viewer={viewer}>
      <OpenSeadragonAnnotationLayer 
        annotations={annotations} 
        onAnnotationsChange={setAnnotations} />
    </OpenSeadragonViewer>
  </Annotorious>
);

// @ts-expect-error a viewer either creates (options) or adopts (viewer), never both
export const Both = () => <OpenSeadragonViewer options={{}} viewer={viewer} />;

// @ts-expect-error className only applies to viewers the component creates
export const AdoptedWithClass = () => <OpenSeadragonViewer viewer={viewer} className="x" />;

export const Events = () => {
  // Inferred: default annotation type
  useLifecycleEvent('createAnnotation', a => console.log(a.id));

  // Explicit: custom annotation type
  useLifecycleEvent<'updateAnnotation', ImageAnnotationLike>('updateAnnotation', (a, prev) => 
    console.log(a.target, prev.target));

  return null;
}
