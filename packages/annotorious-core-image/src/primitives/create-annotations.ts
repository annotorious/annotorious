import { createSignal, onCleanup } from 'solid-js';
import type {
  AnnotationStore, 
  RuntimeAnnotation, 
  RuntimeDraftAnnotation
} from '@annotorious/core';

export const createAnnotations = <
  I extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(store: AnnotationStore<I, D>) => {
  const [annotations, setAnnotations] = createSignal<I[]>(store.getAnnotations());
  const [drafts, setDrafts] = createSignal<D[]>(store.getDrafts());

  const onChange = () => {
    setAnnotations(store.getAnnotations());
    setDrafts(store.getDrafts());
  };

  store.observe(onChange);
  onCleanup(() => store.unobserve(onChange));

  return { annotations, drafts };
}