import { useEffect, useLayoutEffect, useRef } from 'react';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Keeps a ref to the latest value. Lets subscriptions call the latest
 * callback without re-subscribing whenever the callback identity changes.
 */
export const useLatest = <T>(value: T) => {
  const ref = useRef(value);

  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });

  return ref;
}
