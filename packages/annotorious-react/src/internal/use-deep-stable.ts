import { useState } from 'react';
import { dequal } from 'dequal/lite';

/**
 * Returns the previous reference for as long as the value is deep-equal,
 * so that inline objects (e.g. options) don't re-trigger effects.
 */
export const useDeepStable = <T>(value: T): T => {
  const [stable, setStable] = useState(() => value);

  if (stable === value || dequal(stable, value))
    return stable;

  // React's "storing information from previous renders" pattern
  setStable(() => value);
  return value;
}
