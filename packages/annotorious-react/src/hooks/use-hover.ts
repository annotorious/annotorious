import type { Annotation } from '@annotorious/core';
import type { AnyAnnotator } from '../annotorious-provider';
import { useAnnotatorSnapshot, type SnapshotSource } from './use-annotator-snapshot';
import { useResolvedAnnotator } from './use-annotator';

const hoverSource = (anno: AnyAnnotator): SnapshotSource<unknown> => ({
  subscribe: onChange => anno.state.hover.listen(onChange),
  read: () => {
    const id = anno.state.hover.current;
    return id ? anno.getAnnotationById(id) : undefined;
  }
});

const isSameAnnotation = (a: unknown, b: unknown) =>
  (a as { id?: string } | undefined)?.id === (b as { id?: string } | undefined)?.id;

/**
 * Returns the annotation currently under the pointer, if any.
 * 
 * TODO: re-render on store updates to the hovered annotation
 */
export const useHover = <E = Annotation>(annotator?: AnyAnnotator): E | undefined => {
  const anno = useResolvedAnnotator(annotator);
  return useAnnotatorSnapshot(anno, hoverSource, undefined, isSameAnnotation) as E | undefined;
}
