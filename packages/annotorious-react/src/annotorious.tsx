import { useMemo, useState, type ReactNode } from 'react';

import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from 'react';
import type { Annotator } from '@annotorious/core';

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

    setAnnotator(current => current ?? annotator);

    // Only clear the slot if it still holds this annotator
    return () => setAnnotator(current => current === annotator ? undefined : current);
  }, [annotator, setAnnotator]);
}

export interface AnnotoriousProps {

  children?: ReactNode;

}

/**
 * The root of an Annotorious scope. Holds exactly one annotator, which the 
 * annotation layer below registers here. All hooks inside the scope resolve 
 * to this annotator, including in siblings of the viewer (toolbars, sidebars).
 * Use one <Annotorious> per annotator.
 */
export const Annotorious = (props: AnnotoriousProps) => {
  const [annotator, setAnnotator] = useState<AnyAnnotator>();

  const value = useMemo(() => ({ annotator, setAnnotator }), [annotator]);

  return (
    <AnnotoriousContext.Provider value={value}>
      {props.children}
    </AnnotoriousContext.Provider>
  );
}
