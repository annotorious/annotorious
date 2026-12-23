import type { Annotator } from '@annotorious/core';
import { useAnnotoriousContext, type AnyAnnotator } from '../internal/annotorious-context';

/**
 * Returns the vanilla annotator of the enclosing <Annotorious>, or `undefined`
 * while none is mounted. Re-renders only when the instance changes (mount/unmount),
 * never on annotator state changes.
 * 
 * @example const anno = useAnnotator<OpenSeadragonAnnotator>();
 */
export const useAnnotator = <A extends AnyAnnotator = Annotator>(): A | undefined =>
  useAnnotoriousContext('useAnnotator').annotator as A | undefined;
