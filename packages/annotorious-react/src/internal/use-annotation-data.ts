import { useEffect, useReducer, useRef } from 'react';
import { Origin } from '@annotorious/core';
import type { AnnotationDataProps } from '../annotation-layer-props';
import type { AnyAnnotator } from './annotorious-context';
import { warnOnce } from './dev';
import { useLatest } from './use-latest';

/** Controlled vs. uncontrolled annotation data, for annotation layer components. */
export const useAnnotationData = <E>(anno: AnyAnnotator | undefined, props: AnnotationDataProps<E>) => {
  const { annotations } = props;

  const isControlled = annotations !== undefined;

  const initiallyControlled = useRef(isControlled);

  useEffect(() => {
    if (initiallyControlled.current !== isControlled) 
      warnOnce('mode-switch', 
        `An annotation layer switched between controlled ('annotations') and uncontrolled ` +
        `('defaultAnnotations') mode. Choose one mode for the lifetime of the component.`);
  }, [isControlled]);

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

    const onRemoteChange = () => {
      if (isControlled && !isSyncing.current)
        warnOnce('controlled-remote',
          `A controlled annotation layer received a remote store change (e.g. from a sync plugin). ` +
          `Controlled mode does not support realtime sync: the parent's 'annotations' prop will ` +
          `overwrite remote changes. Use the uncontrolled mode instead.`);
    }

    anno.store.observe(onLocalChange, { origin: Origin.LOCAL, scope: 'annotations' });
    anno.store.observe(onRemoteChange, { origin: Origin.REMOTE, scope: 'annotations' });

    return () => {
      anno.store.unobserve(onLocalChange);
      anno.store.unobserve(onRemoteChange);
    };
  }, [anno, isControlled, onAnnotationsChange]);
}
