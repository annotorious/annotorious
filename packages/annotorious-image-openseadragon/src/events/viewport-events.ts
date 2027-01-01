import type OpenSeadragon from 'openseadragon';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import type { AnnotationIndexes, ImageRegistry } from '../state';

/** Ignores the order, which may change when the spatial index is updated **/
const isSameSet = (a: readonly string[], b: readonly string[]) => {
  if (a.length !== b.length) return false;

  const ids = new Set(a);
  return b.every(id => ids.has(id));
}

/** 
 * Keeps the viewport state in sync with the annotations that intersect the 
 * visible area. Must be attached after the annotation indexes, because store 
 * observers run in order, and we need the indexes to be up to date.
 */
export const attachViewportEvents = <E>(
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'viewport'>,
  registry: ImageRegistry,
  imageIndexes: AnnotationIndexes
) => {
  const { viewport } = state;

  const update = () => {
    const visible = registry.all().flatMap(({ source, tiledImage }) => {
      // If the viewer is rotated, this is the box around the (rotated) visible area
      const bounds = viewer.viewport.getBounds(true).getBoundingBox();
      const { x, y, width, height } = tiledImage.viewportToImageRectangle(bounds, true);

      const intersecting = imageIndexes.get(source)?.getIntersecting({
        minX: x,
        minY: y,
        maxX: x + width,
        maxY: y + height
      });

      return (intersecting || []).map(target => target.annotationId);
    });

    // Don't notify on every edit, or if the user pans without bringing anything in or out of view
    if (!isSameSet(viewport.get(), visible))
      viewport.set(visible);
  }

  // Ignore drafts - they are not part of the viewport state, and change on every pointer move
  store.observe(update, { scope: 'annotations' });

  // Note that OSD also fires this after resize, and after immediate viewport changes
  viewer.addHandler('animation-finish', update);

  const destroy = () => {
    store.unobserve(update);
    viewer.removeHandler('animation-finish', update);
  }

  return { destroy, update };
}
