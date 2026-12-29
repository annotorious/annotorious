import type OpenSeadragon from 'openseadragon';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { isImageAnnotation } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { getImageScreenLayout, layoutToScreenBounds, screenToClientRect } from '../utils/viewer-utils';
import type { ImageRegistry } from './image-registry';

const isSameRect = (a: DOMRect | undefined, b: DOMRect | undefined) =>
  a === b || (a !== undefined && b !== undefined &&
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/** Tracks where annotations are in the browser window **/
export const buildClientBoundsObserver = (
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  registry: ImageRegistry
) => {
  const observers = new Set<() => void>();

  const getClientBounds = (id: string): DOMRect | undefined => {
    const annotation = store.getAnnotation(id);
    if (!annotation || !isImageAnnotation(annotation)) return;

    const source = registry.resolveSource(annotation.target.source);
    const image = source === null ? undefined : registry.get(source);
    if (!image) return;

    const { bounds } = annotation.target.selector.geometry;
    return screenToClientRect(viewer, layoutToScreenBounds(getImageScreenLayout(image), bounds));
  }

  // Callbacks may add or remove observers: iterate over a copy
  const refresh = () => [...observers].forEach(update => {
    if (observers.has(update)) update();
  });

  // Listeners are attached only while there are observers
  const attach = () => {
    viewer.addHandler('update-viewport', refresh);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);

    // Ignore drafts - they can't be observed, and change on every pointer move
    store.observe(refresh, { scope: 'annotations' });
  }

  const detach = () => {
    viewer.removeHandler('update-viewport', refresh);
    window.removeEventListener('scroll', refresh, true);
    window.removeEventListener('resize', refresh);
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

  return { destroy, observe, refresh };
}
