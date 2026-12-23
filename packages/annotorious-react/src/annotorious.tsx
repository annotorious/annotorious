import { useMemo, useState, type ReactNode } from 'react';
import { AnnotoriousContext, type AnyAnnotator } from './internal/annotorious-context';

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
