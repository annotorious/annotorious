import { createSignal, onCleanup } from 'solid-js';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';

type Store = Pick<
  ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  'getAnnotations' | 'getDrafts' | 'observe' | 'unobserve'
>;

/**
 * The annotations in the store, as a signal. Draft changes (e.g. while the
 * user is drawing) don't trigger an update.
 */
export const createAnnotationList = (store: Store) => {
  const [annotations, setAnnotations] = createSignal<RuntimeImageAnnotation[]>(
    store.getAnnotations(), { ownedWrite: true });

  const onChange = () => setAnnotations(store.getAnnotations());

  store.observe(onChange, { scope: 'annotations' });
  onCleanup(() => store.unobserve(onChange));

  return annotations;
}

/** The drafts in the store, as a signal **/
export const createDraftList = (store: Store) => {
  const [drafts, setDrafts] = createSignal<RuntimeDraftAnnotation[]>(
    store.getDrafts(), { ownedWrite: true });

  const onChange = () => setDrafts(store.getDrafts());

  store.observe(onChange, { scope: 'drafts' });
  onCleanup(() => store.unobserve(onChange));

  return drafts;
}
