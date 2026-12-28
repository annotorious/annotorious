import type { AnnotationStore } from '../annotation-store';
import { createCustomState, type CustomState, type CustomStateChange } from './create-custom-state';
import { createHoverState, type HoverState } from './create-hover-state';
import { createViewportState, type ViewportState } from './create-viewport-state';
import type { 
  Annotation, 
  AnnotationState,  
  FormatAdapter, 
  RuntimeAnnotation, 
  SelectorOf, 
  UserOf 
} from '../../model';
import {
  createSelectionState,
  type Selection,
  type SelectionState,
  type UserSelectActionExpression
} from './create-selection-state';

export type AnnotatorStateChange<C> =
  | { type: 'hover', id: string | null }
  | { type: 'selection', selection: Selection }
  | { type: 'viewport', inViewport: readonly string[] }
  | ({ type: 'custom' } & CustomStateChange<C>);

export interface AnnotationStateOptions<I extends RuntimeAnnotation, E> {

  defaultSelectionAction?: UserSelectActionExpression<E>;

  adapter?: FormatAdapter<I, E> | undefined;

}

export interface AnnotationStateStore<
  I extends RuntimeAnnotation = RuntimeAnnotation, 
  E = Annotation<SelectorOf<I>, UserOf<I>>, 
  C = unknown> {

  hover: HoverState<I>;

  selection: SelectionState<I, E>;

  custom: CustomState<C>;

  viewport: ViewportState;

  get(id: string): AnnotationState<C>;

  subscribe(listener: (change: AnnotatorStateChange<C>) => void): () => void;

  destroy(): void;

}

export const createAnnotationStateStore = <
  I extends RuntimeAnnotation = RuntimeAnnotation,
  E = Annotation<SelectorOf<I>, UserOf<I>>,
  C = unknown
>(
  store: Pick<AnnotationStore<I>, 'observe' | 'unobserve' | 'getAnnotation'>,
  options: AnnotationStateOptions<I, E> = {}
): AnnotationStateStore<I, E, C> => {
  const hover = createHoverState<I>(store);

  const selection = createSelectionState<I, E>(
    store,
    options.defaultSelectionAction,
    options.adapter);

  const custom = createCustomState<I, C>(store);

  const viewport = createViewportState();

  let destroyed = false;

  const subscriptions = new Set<() => void>();

  const subscribe = (listener: (change: AnnotatorStateChange<C>) => void) => {
    if (destroyed)
      throw new Error('Cannot subscribe to a destroyed annotation state');

    const unsubscribeHover = hover.listen(id => listener({ type: 'hover', id }));

    const unsubscribeSelection = selection.listen(
      selection => listener({ type: 'selection', selection }));

    const unsubscribeCustom = custom.listen(change =>
      listener({ type: 'custom', ...change }));

    const unsubscribeViewport = viewport.listen(
      inViewport => listener({ type: 'viewport', inViewport }));

    const unsubscribe = () => {
      if (!subscriptions.delete(unsubscribe))
        return;

      unsubscribeHover();
      unsubscribeSelection();
      unsubscribeCustom();
      unsubscribeViewport();
    }

    subscriptions.add(unsubscribe);

    return unsubscribe;
  }

  const destroy = () => {
    if (destroyed) return;

    destroyed = true;

    [...subscriptions].forEach(unsubscribe => unsubscribe());

    hover.destroy();
    selection.destroy();
    custom.destroy();
  }

  const get = (id: string) => {
    const customState = custom.get(id);

    return {
      ...(customState === undefined ? {} : { custom: customState }),
      selected: selection.isSelected(id),
      hovered: hover.current === id
    };
  }

  return {
    hover,
    selection,
    custom,
    viewport,
    get,
    subscribe,
    destroy
  };

}
