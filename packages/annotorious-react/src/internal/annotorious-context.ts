import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from 'react';
import type { Annotator } from '@annotorious/core';
import { warnOnce } from './dev';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAnnotator = Annotator<any, any, any>;

export interface AnnotoriousContextValue {

  annotator: AnyAnnotator | undefined;

  setAnnotator: Dispatch<SetStateAction<AnyAnnotator | undefined>>;

}

/**
 * Holds only the annotator *instance*, which changes on mount/unmount.
 * Annotator state (annotations, selection, ...) is never copied into React 
 * state: hooks subscribe to the vanilla stores directly.
 */
export const AnnotoriousContext = createContext<AnnotoriousContextValue | null>(null);

export const useAnnotoriousContext = (consumer: string) => {
  const context = useContext(AnnotoriousContext);

  if (!context)
    throw new Error(`[@annotorious/react] ${consumer} must be used inside <Annotorious>`);

  return context;
}

/**
 * Used by annotation layers to register their annotator with the enclosing <Annotorious>.
 */
export const useRegisterAnnotator = (consumer: string, annotator: AnyAnnotator | undefined) => {
  const { setAnnotator } = useAnnotoriousContext(consumer);

  useEffect(() => {
    if (!annotator) return;

    setAnnotator(current => {
      if (current && current !== annotator) {
        warnOnce('multiple-annotators', 
          `Only one annotation layer per <Annotorious> is supported. ` +
          `Wrap each annotation layer in its own <Annotorious>.`);

        return current;
      }

      return annotator;
    });

    // Only clear the slot if it still holds this annotator
    return () => setAnnotator(current => current === annotator ? undefined : current);
  }, [annotator, setAnnotator]);
}
