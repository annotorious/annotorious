import { useEffect, useReducer, useRef } from 'react';
import { Origin } from '@annotorious/core';
import type { AnnotationDataProps } from '../../annotation-layer-props';
import type { AnyAnnotator } from '../../annotorious';
import { useLatest } from './use-latest';

/** Controlled vs. uncontrolled annotation data, for annotation layer components. */
export const useAnnotationData = <E>(anno: AnyAnnotator | undefined, props: AnnotationDataProps<E>) => {
  const { annotations } = props;

  const isControlled = annotations !== undefined;

  const initiallyControlled = useRef(isControlled);

  // Uncontrolled: load default annotations, once per annotator instance
  const defaultAnnotations = useRef(props.defaultAnnotations);

  useEffect(() => {
    if (anno && !initiallyControlled.current && defaultAnnotations.current)
      anno.setAnnotations(defaultAnnotations.current, true);
  }, [anno]);

  // Controlled: mirror the prop into the store. setAnnotations writes with 
  // Origin.REMOTE, so this fires no lifecycle events and adds no undo history.
  const isSyncing = useRef(false);

  const [revision, forceResync] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!anno || annotations === undefined) return;

    isSyncing.current = true;

    try {
      anno.setAnnotations(annotations, true);
    } finally {
      isSyncing.current = false;
    }
  }, [anno, annotations, revision]);

  // Report committed local changes
  const onAnnotationsChange = useLatest(props.onAnnotationsChange);

  useEffect(() => {
    if (!anno) return;

    const onLocalChange = () => {
      onAnnotationsChange.current?.(anno.getAnnotations());

      // Re-render, so that the sync effect reverts the store
      // if the parent didn't apply the change
      if (isControlled) forceResync();
    }

    anno.store.observe(onLocalChange, { origin: Origin.LOCAL, scope: 'annotations' });

    return () => {
      anno.store.unobserve(onLocalChange);
    };
  }, [anno, isControlled, onAnnotationsChange]);
}
