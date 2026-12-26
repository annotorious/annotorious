import { useEffect } from 'react';
import type { LifecycleEvents } from '@annotorious/core';
import type { AnnotatorEventProps } from '../../annotation-layer-props';
import type { AnyAnnotator } from '../../annotorious-context';
import { useLatest } from './use-latest';

type AnyCallback = (...args: unknown[]) => void;

/**
 * Subscribes to an annotator lifecycle event. Always calls the latest callback,
 * so inline callbacks don't cause re-subscription on every render.
 */
export const useAnnotatorEvent = <E, K extends keyof LifecycleEvents<E>>(
  anno: AnyAnnotator | undefined,
  event: K,
  callback: LifecycleEvents<E>[K] | undefined
) => {
  const callbackRef = useLatest(callback);

  const hasCallback = callback !== undefined;

  useEffect(() => {
    if (!anno || !hasCallback) return;

    const handler = (...args: unknown[]) =>
      (callbackRef.current as AnyCallback | undefined)?.(...args);

    anno.on(event, handler);
    return () => anno.off(event, handler);
  }, [anno, event, hasCallback, callbackRef]);
}

/** Wires the lifecycle event props of an annotation layer component. */
export const useAnnotatorEvents = <E>(anno: AnyAnnotator | undefined, props: AnnotatorEventProps<E>) => {
  useAnnotatorEvent<E, 'clickAnnotation'>(anno, 'clickAnnotation', props.onClickAnnotation);
  useAnnotatorEvent<E, 'createAnnotation'>(anno, 'createAnnotation', props.onCreateAnnotation);
  useAnnotatorEvent<E, 'deleteAnnotation'>(anno, 'deleteAnnotation', props.onDeleteAnnotation);
  useAnnotatorEvent<E, 'mouseEnterAnnotation'>(anno, 'mouseEnterAnnotation', props.onMouseEnterAnnotation);
  useAnnotatorEvent<E, 'mouseLeaveAnnotation'>(anno, 'mouseLeaveAnnotation', props.onMouseLeaveAnnotation);
  useAnnotatorEvent<E, 'selectionChanged'>(anno, 'selectionChanged', props.onSelectionChange);
  useAnnotatorEvent<E, 'updateAnnotation'>(anno, 'updateAnnotation', props.onUpdateAnnotation);
}
