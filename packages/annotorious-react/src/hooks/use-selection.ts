import type { Annotation } from '@annotorious/core';
import { createSelectionSource, EMPTY_SELECTION, isSameSelection } from '../internal/selection-source';
import { useAnnotatorSnapshot } from '../internal/use-annotator-snapshot';
import { useAnnotator } from './use-annotator';

export interface SelectedAnnotation<E = Annotation> {

  annotation: E;
  
  editable?: boolean;

}

/** The selection, with selected IDs resolved to annotations (in external format). */
export interface ResolvedSelection<E = Annotation> {

  selected: SelectedAnnotation<E>[];

  /** 
   * The selection before the most recent selection change. Tracked per 
   * component, from the time it mounts.
   */
  previous: SelectedAnnotation<E>[];

  event?: PointerEvent | KeyboardEvent;

}

/**
 * Returns the current selection, resolved to annotations. Re-renders when
 * the selection changes, or when a selected annotation is updated.
 */
export const useSelection = <E = Annotation>(): ResolvedSelection<E> => {
  const anno = useAnnotator();
  return useAnnotatorSnapshot(anno, createSelectionSource, EMPTY_SELECTION, isSameSelection) as ResolvedSelection<E>;
}
