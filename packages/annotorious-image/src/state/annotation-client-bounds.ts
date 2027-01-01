import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { createClientBoundsObserver } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { getImageSize, type AnnotatableImage } from '../utils';

/** Tracks where annotations are in the browser window **/
export const buildClientBoundsObserver = (
  image: AnnotatableImage,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>
) => createClientBoundsObserver(store, {
  getClientBounds: annotation => {
    const size = getImageSize(image);
    const rendered = image.getBoundingClientRect();

    // Not loaded yet, or not displayed
    if (!(size.width > 0 && size.height > 0 && rendered.width > 0 && rendered.height > 0)) return;

    // Like the annotation layer, the image may be stretched
    const kx = rendered.width / size.width;
    const ky = rendered.height / size.height;

    const { minX, minY, maxX, maxY } = annotation.target.selector.geometry.bounds;

    return new DOMRect(
      rendered.left + kx * minX,
      rendered.top + ky * minY,
      kx * (maxX - minX),
      ky * (maxY - minY)
    );
  },

  listen: onChange => {
    image.addEventListener('load', onChange);

    const resizeObserver = typeof ResizeObserver === 'undefined' 
      ? undefined : new ResizeObserver(onChange);

    resizeObserver?.observe(image);

    return () => {
      image.removeEventListener('load', onChange);
      resizeObserver?.disconnect();
    }
  }
});
