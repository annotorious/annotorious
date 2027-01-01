import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { isImageAnnotation } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { getImageSize, type AnnotatableImage } from '../utils';

const isSameRect = (a: DOMRect | undefined, b: DOMRect | undefined) =>
  a === b || (a !== undefined && b !== undefined &&
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/** Tracks where annotations are in the browser window **/
export const buildClientBoundsObserver = (
  image: AnnotatableImage,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>
) => {
  const observers = new Set<() => void>();

  let resizeObserver: ResizeObserver | undefined;

  const getClientBounds = (id: string): DOMRect | undefined => {
    const annotation = store.getAnnotation(id);
    if (!annotation || !isImageAnnotation(annotation)) return;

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
  }

  // Callbacks may add or remove observers: iterate over a copy
  const refresh = () => [...observers].forEach(update => {
    if (observers.has(update)) update();
  });

  const attach = () => {
    image.addEventListener('load', refresh);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(refresh);
      resizeObserver.observe(image);
    }

    store.observe(refresh, { scope: 'annotations' });
  }

  const detach = () => {
    image.removeEventListener('load', refresh);
    window.removeEventListener('scroll', refresh, true);
    window.removeEventListener('resize', refresh);

    resizeObserver?.disconnect();
    resizeObserver = undefined;

    store.unobserve(refresh);
  }

  const observe = (id: string, onChange: (bounds: DOMRect | undefined) => void) => {
    let current = getClientBounds(id);

    const update = () => {
      const next = getClientBounds(id);
      if (isSameRect(current, next)) return;

      current = next;
      onChange(next);
    }

    if (observers.size === 0) attach();
    observers.add(update);

    onChange(current);

    return () => {
      if (observers.delete(update) && observers.size === 0) detach();
    }
  }

  const destroy = () => {
    if (observers.size === 0) return;
    observers.clear();
    detach();
  }

  return { destroy, observe };
}
