import type { Annotation, LifecycleEvents } from '@annotorious/core';
import { useAnnotatorEvent } from '../internal/use-annotator-events';
import { useAnnotator } from './use-annotator';

/**
 * Subscribes to an annotator lifecycle event. Inline callbacks are fine: 
 * the latest callback is always called, without re-subscribing.
 * 
 * @example useLifecycleEvent('createAnnotation', annotation => api.save(annotation));
 * @example useLifecycleEvent<'createAnnotation', MyAnnotation>('createAnnotation', a => ...);
 */
export const useLifecycleEvent = <K extends keyof LifecycleEvents, E = Annotation>(
  event: K,
  callback: LifecycleEvents<E>[K]
) => {
  const anno = useAnnotator();
  useAnnotatorEvent<E, K>(anno, event, callback);
}
