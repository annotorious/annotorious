import type OpenSeadragon from 'openseadragon';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { createClientBoundsObserver } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import {
  getImageScreenLayout,
  layoutToImageTransform,
  layoutToScreenBounds,
  screenToClientRect
} from '../utils/viewer-utils';
import type { ImageRegistry } from './image-registry';

const getLayout = (registry: ImageRegistry, targetSource: string | undefined) => {
  const source = registry.resolveSource(targetSource);
  const image = source === null ? undefined : registry.get(source);
  return image && getImageScreenLayout(image);
}

/** Tracks where annotations and images are on screen **/
export const buildClientBoundsObserver = (
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  registry: ImageRegistry
) => createClientBoundsObserver(store, {
  getClientBounds: ({ target }) => {
    const layout = getLayout(registry, target.source);
    return layout && screenToClientRect(viewer, 
      layoutToScreenBounds(layout, target.selector.geometry.bounds));
  },

  getImageTransform: source => {
    const layout = getLayout(registry, source);
    return layout && layoutToImageTransform(layout);
  },

  listen: onChange => {
    viewer.addHandler('update-viewport', onChange);
    return () => viewer.removeHandler('update-viewport', onChange);
  }
});
