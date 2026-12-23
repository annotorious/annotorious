import { dequal } from 'dequal/lite';
import { UserSelectAction, type AnnotationState } from '@annotorious/core';
import type { AnyAnnotator } from '../internal/annotorious-context';
import { observeAnnotations } from '../internal/observe-annotations';
import { useAnnotatorSnapshot, type SnapshotSource } from '../internal/use-annotator-snapshot';
import { useAnnotator } from './use-annotator';

/** The state of a single annotation, plus how the user may interact with it. */
export type AnnotationStateWithAction<C = unknown> = AnnotationState<C> & {

  /** 
   * The result of the annotator's `userSelectAction` for this annotation: EDIT,
   * SELECT or NONE (inert). NONE if the annotation doesn't exist.
   */
  selectAction: UserSelectAction;

}

const EMPTY: AnnotationStateWithAction<never> = {
  selected: false,
  hovered: false,
  selectAction: UserSelectAction.NONE
};

const createAnnotationStateSource = (
  anno: AnyAnnotator, 
  id: string
): SnapshotSource<AnnotationStateWithAction<unknown>> => ({
  subscribe: onChange => {
    // Hover, selection, custom state and userSelectAction changes
    const unsubscribeState = anno.state.subscribe(() => onChange());

    // Changes to the annotation itself (userSelectAction may be a function of it)
    const unobserve = observeAnnotations(anno, [id], onChange);

    return () => {
      unsubscribeState();
      unobserve();
    };
  },
  read: () => {
    const annotation = anno.store.getAnnotation(id);

    const selectAction = annotation 
      ? anno.state.selection.evalSelectAction(annotation) 
      : UserSelectAction.NONE;

    return { ...anno.state.get(id), selectAction };
  }
});

/**
 * Returns the state of a single annotation: selected, hovered, custom state, 
 * and the evaluated select action (e.g. to render a side note as inert when 
 * the action is NONE). Re-renders only when this annotation's state changes.
 * 
 * @example const { selected, hovered, selectAction } = useAnnotationState(id);
 */
export const useAnnotationState = <C = unknown>(id: string): AnnotationStateWithAction<C> => {
  const anno = useAnnotator();

  return useAnnotatorSnapshot(
    anno, 
    a => createAnnotationStateSource(a, id), 
    EMPTY, 
    dequal, 
    [id]
  ) as AnnotationStateWithAction<C>;
}
