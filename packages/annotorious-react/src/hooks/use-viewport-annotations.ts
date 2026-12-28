import { dequal } from 'dequal/lite';
import type { Annotation, AnyAnnotator } from '@annotorious/core';
import { debounce } from '../utils/debounce';
import { observeAnnotations } from '../utils/observe-annotations';
import { useAnnotatorSnapshot, type SnapshotSource } from './internal/use-annotator-snapshot';

const EMPTY: never[] = [];

const createViewportSource = (anno: AnyAnnotator, debounceMs?: number): SnapshotSource<unknown[]> => ({
  subscribe: onChange => {
    const { viewport } = anno.state;

    const debounced = debounceMs ? debounce(onChange, debounceMs) : undefined;
    const notify = debounced ?? onChange;

    // Re-render on viewport changes, and on store updates to the visible annotations
    const observeVisible = () => observeAnnotations(anno, viewport.get(), notify);

    let unobserve = observeVisible();

    const unlisten = viewport.listen(() => {
      unobserve();
      unobserve = observeVisible();
      notify();
    });

    return () => {
      unlisten();
      unobserve();
      debounced?.cancel();
    };
  },
  read: () => anno.state.viewport.get()
    .map(id => anno.getAnnotationById(id))
    .filter(annotation => annotation !== undefined)
});

/**
 * Returns the annotations that are currently in the viewport, in the annotator's
 * external format and in no particular order. Re-renders when the set of visible 
 * annotations changes, or when a visible annotation is updated. With `debounce`,
 * re-renders only after changes have paused for that many ms.
 */
export const useViewportAnnotations = <E = Annotation>(debounce?: number): E[] =>
  useAnnotatorSnapshot(
    a => createViewportSource(a, debounce), 
    EMPTY, 
    dequal, 
    [debounce]
  ) as E[];
