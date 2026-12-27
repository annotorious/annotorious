import type { Annotator, AnyAnnotator } from '@annotorious/core';
import { useAnnotoriousContext } from '../annotorious';

/**
 * Returns the vanilla annotator of the enclosing <Annotorious>, or `undefined`
 * while none is mounted. Re-renders only when the instance changes (mount/unmount),
 * never on annotator state changes.
 * 
 * @example const anno = useAnnotator<OpenSeadragonAnnotator>();
 */
export const useAnnotator = <A extends AnyAnnotator = Annotator>(): A | undefined =>
  useAnnotoriousContext().annotator as A | undefined;
