import { createSignal, onCleanup } from 'solid-js';
import type {
  AnnotationStore, 
  RuntimeAnnotation, 
  RuntimeDraftAnnotation
} from '@annotorious/core';

/**
 * The annotations and drafts in the store, as signals. Each updates
 * independently: draft changes (e.g. while the user is drawing) don't
 * trigger an update of the annotations, and vice versa.
 */
export const createAnnotations = <
  I extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(store: Pick<AnnotationStore<I, D>, 'getAnnotations' | 'getDrafts' | 'observe' | 'unobserve'>) => {
  const [annotations, setAnnotations] = createSignal<I[]>(
    store.getAnnotations(), { ownedWrite: true });

  const [drafts, setDrafts] = createSignal<D[]>(
    store.getDrafts(), { ownedWrite: true });

  const onChangeAnnotations = () => setAnnotations(store.getAnnotations());

  const onChangeDrafts = () => setDrafts(store.getDrafts());

  store.observe(onChangeAnnotations, { scope: 'annotations' });
  store.observe(onChangeDrafts, { scope: 'drafts' });

  onCleanup(() => {
    store.unobserve(onChangeAnnotations);
    store.unobserve(onChangeDrafts);
  });

  return { annotations, drafts };
}
