import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createAnnotationStateStore,
  createAnnotationStore,
  createBaseAnnotator,
  createLifecycleObserver,
  createUndoStack,
  Origin,
  type Annotator,
  type RuntimeAnnotation
} from '@annotorious/core';
import { AnnotoriousContext } from '../src/annotorious';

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
  const lifecycle = createLifecycleObserver(store, state, undoStack);

  store.upsertAnnotations(annotations, Origin.REMOTE);

  return {
    ...createBaseAnnotator<RuntimeAnnotation>(store, state.selection, undoStack),
    store,
    state,
    on: lifecycle.on,
    off: lifecycle.off,
    destroy: () => {
      lifecycle.destroy();
      undoStack.destroy();
      state.destroy();
    }
  } as Annotator;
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
