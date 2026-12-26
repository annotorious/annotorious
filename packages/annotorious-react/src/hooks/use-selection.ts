import { dequal } from 'dequal/lite';
import type { Annotation } from '@annotorious/core';
import type { AnyAnnotator } from '../annotorious';
import { observeAnnotations } from '../hooks/internal/observe-annotations';
import type { SnapshotSource } from '../hooks/internal/use-annotator-snapshot';
import { useAnnotatorSnapshot } from './internal/use-annotator-snapshot';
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

export const EMPTY_SELECTION: ResolvedSelection<never> = { selected: [], previous: [] };

const isSameSelected = (a: SelectedAnnotation<unknown>[], b: SelectedAnnotation<unknown>[]) =>
  a.length === b.length && a.every((item, idx) => {
    const other = b[idx];
    return other !== undefined && item.editable === other.editable && dequal(item.annotation, other.annotation);
  });

const hasSameIds = (a: SelectedAnnotation<unknown>[], b: SelectedAnnotation<unknown>[]) =>
  a.length === b.length && a.every((item, idx) => 
    (item.annotation as { id?: string }).id === (b[idx]?.annotation as { id?: string } | undefined)?.id);

export const isSameSelection = (a: ResolvedSelection<unknown>, b: ResolvedSelection<unknown>) =>
  a.event === b.event && isSameSelected(a.selected, b.selected) && isSameSelected(a.previous, b.previous);

/** Resolves the selection to annotations, and derives `previous`. */
export const createSelectionSource = (anno: AnyAnnotator): SnapshotSource<ResolvedSelection<unknown>> => {
  const { selection } = anno.state;

  // Tracks the last value read, to derive `previous`
  let last: ResolvedSelection<unknown> = EMPTY_SELECTION;

  return {
    subscribe: onChange => {
      // Re-render on selection changes, and on store updates to the selected annotations
      const observeSelected = () => 
        observeAnnotations(anno, selection.selected.map(({ id }) => id), onChange);

      let unobserve = observeSelected();

      const unlisten = selection.listen(() => {
        unobserve();
        unobserve = observeSelected();
        onChange();
      });

      return () => {
        unlisten();
        unobserve();
      };
    },
    read: () => {
      const { selected, event } = selection;

      const resolved = selected.reduce<SelectedAnnotation<unknown>[]>((all, { id, editable }) => {
        const annotation = anno.getAnnotationById(id);
        if (!annotation) return all;
        return [...all, editable === undefined ? { annotation } : { annotation, editable }];
      }, []);

      // A different set of selected annotations is a selection change. A mere 
      // update to the selected annotations keeps `previous` as it was.
      const previous = hasSameIds(last.selected, resolved) ? last.previous : last.selected;

      last = event 
        ? { selected: resolved, previous, event } 
        : { selected: resolved, previous };

      return last;
    }
  };
}

