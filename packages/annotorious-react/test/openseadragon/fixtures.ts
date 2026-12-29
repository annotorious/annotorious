import type { Annotator, RuntimeAnnotation } from '@annotorious/core';
import { createTestAnnotator } from '../fixtures';

/** A headless annotator without a viewer, but with settable annotation bounds **/
export const createTestOpenSeadragonAnnotator = (annotations: RuntimeAnnotation[]) => {
  const element = document.createElement('div');

  const observers = new Set<() => void>();

  const bounds = new Map(annotations.map(({ id }) => [id, new DOMRect(10, 20, 30, 40)]));

  const annotator = {
    ...createTestAnnotator(annotations),
    element,
    getUser: () => ({ id: 'me' }),
    observeAnnotationClientBounds: (id: string, onChange: (bounds: DOMRect | undefined) => void) => {
      const update = () => onChange(bounds.get(id));
      observers.add(update);
      update();
      return () => observers.delete(update);
    }
  } as unknown as Annotator;

  /** Moves an annotation on screen, like the viewer does on pan and zoom **/
  const moveTo = (id: string, rect: DOMRect | undefined) => {
    if (rect) bounds.set(id, rect);
    else bounds.delete(id);

    observers.forEach(update => update());
  }

  return { annotator, element, moveTo, observers };
}
