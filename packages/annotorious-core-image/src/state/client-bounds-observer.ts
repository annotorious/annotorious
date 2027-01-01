import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { isImageAnnotation, type RuntimeImageAnnotation } from '../model';
import type { ImageAnnotationStore } from './image-annotation-store';

export interface ClientBoundsSource {

  /** Where the annotation is in the browser window. Undefined if it's not displayed. **/
  getClientBounds(annotation: RuntimeImageAnnotation): DOMRect | undefined;

  /** 
   * Listens to annotator-specific changes that move annotations on screen (e.g. zoom), and 
   * returns a function that stops listening. Only called while there are observers.
   */
  listen(onChange: () => void): () => void;

}

const isSameRect = (a: DOMRect | undefined, b: DOMRect | undefined) =>
  a === b || (a !== undefined && b !== undefined &&
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/**
 * Tracks where annotations are in the browser window. Takes care of everything that 
 * works the same for all image annotators: page scroll, window resize and annotation edits.
 */
export const createClientBoundsObserver = (
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  source: ClientBoundsSource
) => {
  const observers = new Set<() => void>();

  let stopListening: (() => void) | undefined;

  const getBounds = (id: string): DOMRect | undefined => {
    const annotation = store.getAnnotation(id);
    return annotation && isImageAnnotation(annotation) ? source.getClientBounds(annotation) : undefined;
  }

  // Callbacks may add or remove observers: iterate over a copy
  const refresh = () => [...observers].forEach(update => {
    if (observers.has(update)) update();
  });

  const attach = () => {
    const stopSource = source.listen(refresh);

    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    store.observe(refresh, { scope: 'annotations' });

    stopListening = () => {
      stopSource();

      window.removeEventListener('scroll', refresh, true);
      window.removeEventListener('resize', refresh);
      store.unobserve(refresh);
    };
  }

  const detach = () => {
    stopListening?.();
    stopListening = undefined;
  }

  /** Reports the current bounds right away, then whenever they change **/
  const observe = (id: string, onChange: (bounds: DOMRect | undefined) => void) => {
    let current = getBounds(id);

    const update = () => {
      const next = getBounds(id);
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
    observers.clear();
    detach();
  }

  return { destroy, observe, refresh };
}
