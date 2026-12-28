import { createEffect, createProjection, createSignal } from 'solid-js';
import type { AnnotationStateStore, RuntimeAnnotation } from '@annotorious/core';

/**
 * Reactive lookup of custom state by annotation ID. Readers only get
 * notified about changes to the IDs they read.
 */
export const createCustomStateLookup = <I extends RuntimeAnnotation = RuntimeAnnotation, E = unknown, C = unknown>(
  state: Pick<AnnotationStateStore<I, E, C>, 'custom'>
): (id: string) => C | undefined => {
  // The store notifies subscribers synchronously on subscribe
  const [values, setValues] = createSignal<ReadonlyMap<string, C>>(
    state.custom.current, { ownedWrite: true });

  createEffect(
    () => state.custom,
    custom => custom.subscribe(values => setValues(() => values)));

  let previous: ReadonlyMap<string, C> = new Map();

  // Tracks revisions rather than the values themselves, because Solid stores
  // would wrap object values in proxies
  const revisions = createProjection<Record<string, number>>(draft => {
    const next = values();

    new Set([...previous.keys(), ...next.keys()]).forEach(id => {
      if (!Object.is(previous.get(id), next.get(id)))
        draft[id] = (draft[id] ?? 0) + 1;
    });

    previous = next;
  }, {});

  return (id: string) => {
    void revisions[id];
    return state.custom.get(id);
  }
}
