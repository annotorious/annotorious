import { useMemo } from 'react';
import type { AnyAnnotator } from '@annotorious/core';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { useAnnotator } from '../hooks/use-annotator';
import { useAnnotatorSnapshot, type SnapshotSource } from '../hooks/internal/use-annotator-snapshot';
import { observeAnnotations } from '../utils/observe-annotations';

/** 
 * The on-screen position of an annotation. Can be passed to positioning libraries
 * as a "virtual element" (Floating UI, Radix, Base UI, etc.)
 */
export interface PopupAnchor {

  /** The viewer element **/
  contextElement: HTMLElement;

  /** The current bounding box of the annotation, relative to the browser window **/
  getBoundingClientRect(): DOMRect;

}

const isSameRect = (a: DOMRect | undefined, b: DOMRect | undefined) =>
  a === b || (a !== undefined && b !== undefined && 
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const createBoundsSource = (
  anno: OpenSeadragonAnnotator<any, any>, 
  id: string | undefined
): SnapshotSource<DOMRect | undefined> => ({
  subscribe: onChange => {
    if (id === undefined) return () => {};

    const { viewer } = anno;

    // Pan, zoom, rotation, flip, viewer resize and image changes
    viewer.addHandler('update-viewport', onChange);

    // Page scroll (in any scrollable ancestor) and resize
    window.addEventListener('scroll', onChange, true);
    window.addEventListener('resize', onChange);

    // Edits to the annotation
    const unobserve = observeAnnotations(anno, [id], onChange);

    return () => {
      viewer.removeHandler('update-viewport', onChange);
      window.removeEventListener('scroll', onChange, true);
      window.removeEventListener('resize', onChange);
      unobserve();
    };
  },
  read: () => id === undefined ? undefined : anno.getClientBounds(id)
});

/**
 * Tracks the on-screen position of an annotation, to build your own popup
 * with any positioning library, or none. Returns `undefined` if there is no
 * such annotation, or its image is not in the viewer.
 * 
 * Returns a new object, and re-renders, whenever the position changes. That's
 * on every frame while the user pans or zooms: use this hook in a small component.
 * 
 * To support fullscreen mode, render the popup into the viewer element 
 * (`anchor.contextElement`), using a portal.
 * 
 * @example const anchor = usePopupAnchor(selected[0]?.annotation.id);
 */
export const usePopupAnchor = (annotationId: string | undefined): PopupAnchor | undefined => {
  const anno = useAnnotator<OpenSeadragonAnnotator<any, any>>();

  const bounds = useAnnotatorSnapshot<DOMRect | undefined>(
    (a: AnyAnnotator) => createBoundsSource(a as OpenSeadragonAnnotator<any, any>, annotationId),
    undefined,
    isSameRect,
    [annotationId]
  );

  return useMemo(() => {
    if (!anno || !bounds || annotationId === undefined) return;

    return {
      contextElement: anno.element,
      // Reads the live position, because layout shifts can move the viewer unnoticed
      getBoundingClientRect: () => anno.getClientBounds(annotationId) ?? bounds
    };
  }, [anno, annotationId, bounds]);
}
