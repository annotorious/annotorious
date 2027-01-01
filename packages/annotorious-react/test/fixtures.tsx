import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { AnnotoriousContext } from '../src/annotorious';
import {
  createAnnotationStateStore,
  createAnnotationStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createPluginManager,
  createUndoStack,
  Origin,
  type Annotator,
  type RuntimeAnnotation
} from '@annotorious/core';

// Tells React that state updates are wrapped in act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const createAnnotation = (id: string, comment = id): RuntimeAnnotation => ({
  id,
  target: { annotationId: id, selector: {} },
  bodies: [{ id: `${id}-body`, annotationId: id, value: comment }]
});

/** The comment set through `createAnnotation` **/
export const getComment = (annotation?: { bodies: { value?: unknown }[] }) => 
  annotation?.bodies[0]?.value;

/** A headless annotator: real core store, state and lifecycle, but no viewer **/
export const createTestAnnotator = (annotations: RuntimeAnnotation[] = []): Annotator => {
  const store = createAnnotationStore<RuntimeAnnotation>();
  const state = createAnnotationStateStore<RuntimeAnnotation>(store);
  const undoStack = createUndoStack(store);
  const plugins = createPluginManager();
  const lifecycle = createLifecycleObserver(store, state, undoStack);

  store.upsertAnnotations(annotations, Origin.REMOTE);

  const annotator = {
    ...createBaseAnnotator<RuntimeAnnotation>(store, state.selection, undoStack),
    addPlugin: (plugin, ...opts) => plugins.add(annotator, plugin, ...opts),
    store,
    state,
    on: lifecycle.on,
    off: lifecycle.off,
    destroy: () => {
      plugins.destroy();
      lifecycle.destroy();
      undoStack.destroy();
      state.destroy();
    }
  } as Annotator;

  return annotator;
}

/** A headless annotator without an image, but with settable annotation bounds **/
export const createTestImageAnnotator = (annotations: RuntimeAnnotation[]) => {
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

export const render = (ui: ReactNode) => {
  const container = document.createElement('div');
  const root = createRoot(container);

  const rerender = (ui: ReactNode) => act(() => root.render(ui));

  rerender(ui);

  return { container, rerender, unmount: () => act(() => root.unmount()) };
}

/** Provides an annotator directly, without an annotation layer **/
export const WithAnnotator = (props: { annotator: Annotator | undefined, children?: ReactNode }) => (
  <AnnotoriousContext.Provider value={{ annotator: props.annotator, setAnnotator: () => {} }}>
    {props.children}
  </AnnotoriousContext.Provider>
);
