import type { StoreObserveOptions } from '@annotorious/core';
import type { AnyAnnotator } from '../../annotorious-context';

/** 
 * @internal Observes store changes to the given annotations only (by 
 * default: committed annotations, not drafts). Returns an unobserve function.
 */
export const observeAnnotations = (
  anno: AnyAnnotator, 
  ids: string[], 
  onChange: () => void,
  options: Omit<StoreObserveOptions, 'annotations'> = {}
): (() => void) => {
  if (ids.length === 0) return () => {};

  // A new function per call: the store unobserves by function identity
  const observer = () => onChange();

  anno.store.observe(observer, { scope: 'annotations', ...options, annotations: ids });
  return () => anno.store.unobserve(observer);
}
