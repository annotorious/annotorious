import type { AnyAnnotator } from '@annotorious/core';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { useAnnotatorSnapshot, type SnapshotSource } from '../hooks/internal/use-annotator-snapshot';

const isSameRect = (a: DOMRect | undefined, b: DOMRect | undefined) =>
  a === b || (a !== undefined && b !== undefined && 
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const createClientBoundsSource = (
  anno: OpenSeadragonAnnotator<any, any>, 
  id: string | undefined
): SnapshotSource<DOMRect | undefined> => ({
  subscribe: onChange => id === undefined
    ? () => {}
    : anno.observeAnnotationClientBounds(id, () => onChange()),
  read: () => {
    if (id === undefined) return;

    // The annotator reports the current bounds synchronously
    let current: DOMRect | undefined;
    anno.observeAnnotationClientBounds(id, bounds => { current = bounds })();
    return current;
  }
});

/**
 * Returns the bounding box of an annotation in the browser window, e.g. to build 
 * your own popup. Returns `undefined` if there is no such annotation, or its image
 * is not in the viewer.
 * 
 * Re-renders whenever the bounds change. That's on every frame while the user pans or 
 * zooms: use this hook in a small component. See the annotator's
 * `observeAnnotationClientBounds` for details.
 * 
 * @example const bounds = useAnnotationClientBounds(selected[0]?.annotation.id);
 */
export const useAnnotationClientBounds = (id: string | undefined): DOMRect | undefined =>
  useAnnotatorSnapshot<DOMRect | undefined>(
    (a: AnyAnnotator) => createClientBoundsSource(a as OpenSeadragonAnnotator<any, any>, id),
    undefined,
    isSameRect,
    [id]
  );
