import { createEffect, createProjection, createSignal } from 'solid-js';
import type { AnnotationState, AnnotationStateStore } from '@annotorious/core';
import { createSelection, type RuntimeImageAnnotation } from '@annotorious/core-image';

const syncKeys = (draft: Record<string, true>, ids: Iterable<string>) => {
  const next = new Set(ids);

  for (const id of Object.keys(draft))
    if (!next.has(id)) delete draft[id];

  next.forEach(id => {
    if (!draft[id]) draft[id] = true;
  });
}

/**
 * Per-annotation selected and hovered state. Backed by projections keyed
 * by annotation ID, so that a hover or selection change only notifies the
 * annotations whose state actually flipped, not every rendered annotation.
 */
export const createAnnotationFlags = <E,>(
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'hover' | 'selection'>
) => {
  const selected = createSelection(state);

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

  const isSelected = (id: string) => Boolean(selectedById[id]);

  const isHovered = (id: string) => Boolean(hoveredById[id]);

  const get = (id: string): AnnotationState => ({
    selected: isSelected(id),
    hovered: isHovered(id)
  });

  return { get, hovered, isHovered, isSelected, selected };
}
