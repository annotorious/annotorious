import { useEffect } from 'react';
import type { RuntimeAnnotation, StoreChangeEvent, StoreObserveOptions } from '@annotorious/core';
import type { AnyAnnotator } from '../annotorious-context';
import { useLatest } from './internal/use-latest';
import { useAnnotator } from './use-annotator';

/**
 * Observes annotation store changes, without causing re-renders. The 
 * building block for large annotation sets and realtime use cases: keep 
 * your own indexes, feed virtualized lists, or sync to a backend.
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

  // Options are small, plain data: compare by value, so inline objects don't re-subscribe
  const optionsKey = JSON.stringify(options);

  useEffect(() => {
    if (!anno) return;

    const observer = (event: StoreChangeEvent<I>) => onChangeRef.current(event);

    anno.store.observe(observer, options);
    return () => anno.store.unobserve(observer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anno, optionsKey, onChangeRef]);
}
