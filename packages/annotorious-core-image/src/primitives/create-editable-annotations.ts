import { createEffect, createSignal } from 'solid-js';
import type { AnnotationStateStore, RuntimeAnnotation } from '@annotorious/core';
import { isImageAnnotation, type RuntimeImageAnnotation } from '../model';
import type { ImageAnnotationStore } from '../state';

export const createEditableAnnotations = <
  I extends RuntimeAnnotation = RuntimeAnnotation,
  E = unknown
>(
  store: Pick<
    ImageAnnotationStore<I | RuntimeImageAnnotation>,
    'getAnnotation' | 'observe' | 'unobserve'
  >,
  state: AnnotationStateStore<I | RuntimeImageAnnotation, E>
) => {
  const [editableIds, setEditableIds] = createSignal<string[]>([], { ownedWrite: true });
  const [annotations, setAnnotations] = createSignal<RuntimeImageAnnotation[]>([], { ownedWrite: true });

  // Track changes to the selection and keep editable IDs
  createEffect(
    () => state.selection,
    selection => selection.subscribe(selection => setEditableIds(
      selection.selected
        .filter(s => s.editable)
        .map(s => s.id))));

  // Resolve editable annotations
  createEffect(
    () => editableIds(),
    ids => {

      const resolve = () => setAnnotations(
        ids.map(id => store.getAnnotation(id)!)
          .filter(a => a && isImageAnnotation(a))
      );

      resolve();

      if (ids.length === 0) return;

      store.observe(resolve, { annotations: ids });
      return () => store.unobserve(resolve);
    });

  return annotations;
}