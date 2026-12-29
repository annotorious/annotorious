import type { Annotator, RuntimeAnnotation } from '@annotorious/core';
import { createTestAnnotator } from '../fixtures';

/** A headless annotator, with a mock viewer and settable annotation bounds **/
export const createTestOpenSeadragonAnnotator = (annotations: RuntimeAnnotation[]) => {
  const element = document.createElement('div');

  const handlers = new Set<() => void>();

  const bounds = new Map(annotations.map(({ id }) => [id, new DOMRect(10, 20, 30, 40)]));

  const annotator = {
    ...createTestAnnotator(annotations),
    element,
    getClientBounds: (id: string) => bounds.get(id),
    getUser: () => ({ id: 'me' }),
    viewer: {
      addHandler: (_: string, handler: () => void) => handlers.add(handler),
      removeHandler: (_: string, handler: () => void) => handlers.delete(handler)
    }
  } as unknown as Annotator;

  /** Moves an annotation on screen, like the viewer does on pan and zoom **/
  const moveTo = (id: string, rect: DOMRect | undefined) => {
    if (rect) bounds.set(id, rect);
    else bounds.delete(id);

    handlers.forEach(handler => handler());
  }

  return { annotator, element, handlers, moveTo };
}
