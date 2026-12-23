import { dequal } from 'dequal/lite';
import type { Annotation, StoreObserveOptions } from '@annotorious/core';
import type { AnyAnnotator } from '../internal/annotorious-context';
import { useDeepStable } from '../internal/use-deep-stable';
import { observeAnnotations } from '../internal/observe-annotations';
import { useAnnotatorSnapshot, type SnapshotSource } from '../internal/use-annotator-snapshot';
import { useAnnotator } from './use-annotator';

export type UseAnnotationOptions = Omit<StoreObserveOptions, 'annotations'>;

const createAnnotationSource = (
  anno: AnyAnnotator, 
  id: string, 
  options?: UseAnnotationOptions
): SnapshotSource<unknown> => ({
  subscribe: onChange => observeAnnotations(anno, [id], onChange, options),
  read: () => anno.getAnnotationById(id)
});

/**
 * Returns a single annotation by ID, and re-renders only when this annotation 
 * changes. Cost per store change is independent of the total number of annotations.
 * 
 * @param options store observation options, e.g. `{ ignore: Ignore.BODY_ONLY }`
 * to re-render on target changes only
 */
export const useAnnotation = <E = Annotation>(id: string, options?: UseAnnotationOptions): E | undefined => {
  const anno = useAnnotator();

  const stableOptions = useDeepStable(options);

  return useAnnotatorSnapshot(
    anno, 
    a => createAnnotationSource(a, id, stableOptions), 
    undefined, 
    dequal, 
    [id, stableOptions]
  ) as E | undefined;
}
