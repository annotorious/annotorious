import { useEffect } from 'react';
import type { AnyAnnotator, RuntimeAnnotation, StoreChangeEvent, StoreObserveOptions } from '@annotorious/core';
import { useLatest } from './internal/use-latest';
import { useAnnotator } from './use-annotator';

/**
 * Observes annotation store changes, without causing re-renders. 
 * 
 * Note that change events carry the annotator's *internal* (runtime) 
 * annotation representation, not the external format.
 */
export const useStoreObserver = <I extends RuntimeAnnotation = RuntimeAnnotation>(
  onChange: (event: StoreChangeEvent<I>) => void,
  options?: StoreObserveOptions
) => {
  const anno = useAnnotator<AnyAnnotator>();

  const onChangeRef = useLatest(onChange);

  const optionsKey = JSON.stringify(options);

  useEffect(() => {
    if (!anno) return;

    const observer = (event: StoreChangeEvent<I>) => onChangeRef.current(event);

    anno.store.observe(observer, options);
    return () => anno.store.unobserve(observer);
  }, [anno, optionsKey, onChangeRef]);
}
