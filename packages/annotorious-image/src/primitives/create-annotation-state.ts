import { createEffect, createProjection, createSignal } from 'solid-js';
import type { AnnotationState, AnnotationStateStore } from '@annotorious/core';
import { createCustomStateLookup, createSelection, type RuntimeImageAnnotation } from '@annotorious/core-image';

const syncKeys = (draft: Record<string, true>, ids: Iterable<string>) => {
  const next = new Set(ids);

  for (const id of Object.keys(draft))
    if (!next.has(id)) delete draft[id];

  next.forEach(id => {
    if (!draft[id]) draft[id] = true;
  });
}

/**
 * Per-annotation selected, hovered and custom state. Backed by projections
 * keyed by annotation ID, so that a change only notifies the annotations
 * whose state is actually different, not every rendered annotation.
 */
export const createAnnotationState = <E,>(
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'custom' | 'hover' | 'selection'>
) => {
  const selected = createSelection(state);

  const getCustom = createCustomStateLookup(state);

  const [hovered, setHovered] = createSignal<string | null>(state.hover.current, { ownedWrite: true });

  createEffect(
    () => state.hover,
    hover => hover.subscribe(id => setHovered(id)));

  const selectedById = createProjection<Record<string, true>>(draft =>
    syncKeys(draft, selected().map(({ id }) => id)), {});

  const hoveredById = createProjection<Record<string, true>>(draft => {
    const id = hovered();
    syncKeys(draft, id ? [id] : []);
  }, {});

  const get = (id: string): AnnotationState => {
    const custom = getCustom(id);

    return {
      ...(custom === undefined ? {} : { custom }),
      selected: Boolean(selectedById[id]),
      hovered: Boolean(hoveredById[id])
    };
  }

  return { get, getCustom, hovered, selected };
}
