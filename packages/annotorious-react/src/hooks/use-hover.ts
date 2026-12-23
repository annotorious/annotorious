import { dequal } from 'dequal/lite';
import type { Annotation } from '@annotorious/core';
import type { AnyAnnotator } from '../internal/annotorious-context';
import { observeAnnotations } from '../internal/observe-annotations';
import { useAnnotatorSnapshot, type SnapshotSource } from '../internal/use-annotator-snapshot';
import { useAnnotator } from './use-annotator';

const createHoverSource = (anno: AnyAnnotator): SnapshotSource<unknown> => ({
  subscribe: onChange => {
    const { hover } = anno.state;

    const observeHovered = () => 
      observeAnnotations(anno, hover.current ? [hover.current] : [], onChange);

    let unobserve = observeHovered();

    const unlisten = hover.listen(() => {
      unobserve();
      unobserve = observeHovered();
      onChange();
    });

    return () => {
      unlisten();
      unobserve();
    };
  },
  read: () => {
    const id = anno.state.hover.current;
    return id ? anno.getAnnotationById(id) : undefined;
  }
});

/**
 * Returns the annotation currently under the pointer, if any.
 */
export const useHover = <E = Annotation>(): E | undefined => {
  const anno = useAnnotator();
  return useAnnotatorSnapshot(anno, createHoverSource, undefined, dequal) as E | undefined;
}
