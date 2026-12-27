import type { AnyAnnotator } from '@annotorious/core';
import { 
  createContext,
  useContext,
  useMemo,
  useState, 
  type ReactNode
} from 'react';

export interface AnnotoriousContextValue {

  annotator: AnyAnnotator | undefined;

  setAnnotator(annotator: AnyAnnotator | undefined): void;

}

export const AnnotoriousContext = createContext<AnnotoriousContextValue | null>(null);

export const useAnnotoriousContext = () => {
  const context = useContext(AnnotoriousContext);

  if (!context)
    throw new Error(`[@annotorious/react] Annotorious hooks and components must be used inside <Annotorious>`);

  return context;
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
