import { useAnnotoriousContext, type AnyAnnotator } from '../annotorious-provider';

/**
 * Returns the vanilla annotator instance of the current scope, or `undefined`
 * while none is mounted. Throws when used outside an `<AnnotoriousProvider>`.
 * 
 * @example const anno = useAnnotator<OpenSeadragonAnnotator>();
 */
export const useAnnotator = <A extends AnyAnnotator = AnyAnnotator>(): A | undefined => {
  const context = useAnnotoriousContext();

  if (!context)
    throw new Error('useAnnotator must be used inside an <AnnotoriousProvider>');

  return context.annotator as A | undefined;
}

/**
 * @internal State hooks accept an explicit instance, so they also work
 * without a provider. Otherwise, they fall back to the scope's annotator.
 */
export const useResolvedAnnotator = <A extends AnyAnnotator = AnyAnnotator>(annotator?: A): A | undefined => {
  const context = useAnnotoriousContext();
  return annotator ?? context?.annotator as A | undefined;
}
