import { createEffect, createSignal, type Accessor } from 'solid-js';
import type { AnnotationStateStore, RuntimeAnnotation, SelectedItem, Selection } from '@annotorious/core';

export const createSelection = <I extends RuntimeAnnotation = RuntimeAnnotation, E = unknown>(
  state: Pick<AnnotationStateStore<I, E>, 'selection'>
): Accessor<SelectedItem[]> => {
  // The store notifies subscribers synchronously on subscribe
  const [selected, setSelected] = createSignal<SelectedItem[]>(
    state.selection.selected, { ownedWrite: true });

  createEffect(
    () => state.selection,
    selection => selection.subscribe(({ selected }) => setSelected(selected)));

  return selected;
}
