import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction
} from 'react';
import type { Annotator } from '@annotorious/core';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAnnotator = Annotator<any, any, any>;

interface AnnotoriousContextValue {

  annotator: AnyAnnotator | undefined;

  setAnnotator: Dispatch<SetStateAction<AnyAnnotator | undefined>>;

}

/** 
 * Holds only the annotator *instance* (which changes on mount/unmount). 
 * Annotator state (annotations, selection, ...) is never copied into this
 * context: hooks subscribe to the vanilla stores directly.
 */
const AnnotoriousContext = createContext<AnnotoriousContextValue | null>(null);

export interface AnnotoriousProviderProps {

  children?: ReactNode;

}

/**
 * Defines an annotator scope. Annotator components anywhere below register 
 * their vanilla instance here, which makes it available to all hooks in the 
 * scope (including in siblings of the viewer, such as toolbars or sidebars).
 */
export const AnnotoriousProvider = (props: AnnotoriousProviderProps) => {
  const [annotator, setAnnotator] = useState<AnyAnnotator>();

  const value = useMemo(() => ({ annotator, setAnnotator }), [annotator]);

  return (
    <AnnotoriousContext.Provider value={value}>
      {props.children}
    </AnnotoriousContext.Provider>
  );
}

/** @internal */
export const useAnnotoriousContext = () => useContext(AnnotoriousContext);

/**
 * @internal Used by annotator components (e.g. OpenSeadragonAnnotatorLayer)
 * to register their vanilla instance with the nearest provider.
 */
export const useRegisterAnnotator = (annotator: AnyAnnotator | undefined) => {
  const setAnnotator = useAnnotoriousContext()?.setAnnotator;

  useEffect(() => {
    if (!setAnnotator || !annotator) return;

    setAnnotator(annotator);

    // Only clear the slot if no other annotator has taken it in the meantime
    return () => setAnnotator(current => current === annotator ? undefined : current);
  }, [annotator, setAnnotator]);
}
