import type OpenSeadragon from 'openseadragon';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { createClientBoundsObserver } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { getImageScreenLayout, layoutToScreenBounds, screenToClientRect } from '../utils/viewer-utils';
import type { ImageRegistry } from './image-registry';

/** Tracks where annotations are in the browser window **/
export const buildClientBoundsObserver = (
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  registry: ImageRegistry
) => createClientBoundsObserver(store, {
  getClientBounds: ({ target }) => {
    const source = registry.resolveSource(target.source);
    const image = source === null ? undefined : registry.get(source);
    if (!image) return;

    return screenToClientRect(viewer, 
      layoutToScreenBounds(getImageScreenLayout(image), target.selector.geometry.bounds));
  },

  listen: onChange => {
    viewer.addHandler('update-viewport', onChange);
    return () => viewer.removeHandler('update-viewport', onChange);
  }
});
