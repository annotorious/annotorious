import type { Annotation, RuntimeAnnotation, SelectorOf, UserOf } from './annotation';
import type { DrawingStyleExpression } from './drawing-style';
import type { AnnotationFilter } from './filter';
import { type FormatAdapter, parseAll } from './format-adapter';
import type { MountedPlugin } from './plugin';
import type { LifecycleEvents } from '../lifecycle';
import { Origin } from '../state';
import type {
  AnnotationStore,
  AnnotationStateStore,
  History,
  SelectionState,
  UndoStack,
  UserSelectActionExpression
} from '../state';

/**
 * Annotator interface - to be implemented by content-specific packages
 * 
 * @typeParam I - Internal (runtime) data model
 * @typeParam E - External representation used by the public API
 */
export interface Annotator<
  I extends RuntimeAnnotation = RuntimeAnnotation,
  E = Annotation<SelectorOf<I>, UserOf<I>>,
  C = unknown
> {

  addAnnotation(annotation: E): void;

  /**
   * Mounts a plugin, and returns the plugin's instance. To remove the plugin,
   * call `destroy()` on the instance. Plugins are destroyed automatically when
   * the annotator is.
   *
   * @example const sync = anno.addPlugin(BroadcastSync, { channel: 'doc-1' });
   */
  addPlugin<O extends unknown[], P extends MountedPlugin>(
    plugin: (anno: this, ...opts: O) => P,
    ...opts: O
  ): P;

  cancelSelected(): void;

  canRedo(): boolean;

  canUndo(): boolean;

  clearAnnotations(): void;

  destroy(): void;

  getAnnotationById(id: string): E | undefined;

  getAnnotations(): E[];

  getHistory(): History<I>;

  getSelected(): E[];

  getUser(): UserOf<I>;

  loadAnnotations(url: string, replace?: boolean): Promise<E[]>;

  redo(): void;

  removeAnnotation(id: string): E | undefined;

  /** Replaces all annotations, or upserts if replace is false. */
  setAnnotations(annotations: E[], replace?: boolean): void;

  setFilter(filter: AnnotationFilter<SelectorOf<I>, UserOf<I>> | undefined): void;

  setSelected(arg?: string | string[], editable?: boolean): void;

  setStyle(style: DrawingStyleExpression<I> | undefined): void;

  setUser(user: UserOf<I>): void;

  setUserSelectAction(action: UserSelectActionExpression<E>): void;

  setVisible(visible: boolean): void;

  undo(): void;

  updateAnnotation(annotation: E): E;
  
  on<T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]): void;

  off<T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]): void;

  store: AnnotationStore<I>;

  state: AnnotationStateStore<I, E, C> ;

}

/** Helper **/
export type AnyAnnotator = Annotator<any, any, any>;

/**
 * Shared annotator base
 */
type BaseAnnotator<
  I extends RuntimeAnnotation,
  E= Annotation<SelectorOf<I>, UserOf<I>>
> = Pick<
  Annotator<I, E>,
  | 'addAnnotation'
  | 'cancelSelected'
  | 'canRedo'
  | 'canUndo'
  | 'clearAnnotations'
  | 'getAnnotationById'
  | 'getAnnotations'
  | 'getHistory'
  | 'getSelected'
  | 'loadAnnotations'
  | 'redo'
  | 'removeAnnotation'
  | 'setAnnotations'
  | 'setSelected'
  | 'setUserSelectAction'
  | 'undo'
  | 'updateAnnotation'
>;

export function createBaseAnnotator<I extends RuntimeAnnotation>(
  store: AnnotationStore<I>,
  selection: SelectionState<I, Annotation<SelectorOf<I>, UserOf<I>>>,
  undoStack: UndoStack<I>
): BaseAnnotator<I>;

export function createBaseAnnotator<I extends RuntimeAnnotation, E>(
  store: AnnotationStore<I>,
  selection: SelectionState<I, E>,
  undoStack: UndoStack<I>,
  adapter: FormatAdapter<I, E>
): BaseAnnotator<I, E>;

export function createBaseAnnotator<I extends RuntimeAnnotation, E>(
  store: AnnotationStore<I>,
  selection: SelectionState<I, E>,
  undoStack: UndoStack<I>,
  adapter?: FormatAdapter<I, E>
): BaseAnnotator<I, E> {
  const serialize = (annotation: I): E =>
    adapter ? adapter.serialize(annotation) : annotation as unknown as E;

  const parse = (input: E): I | undefined => {
    if (!adapter)
      return input as unknown as I;

    const { parsed, error } = adapter.parse(input);
    if (!parsed && error)
      console.error(error);

    return parsed;
  }

  const addAnnotation = (input: E) => {
    const annotation = parse(input);
    if (annotation)
      store.addAnnotation(annotation, Origin.REMOTE);
  }

  const cancelSelected = () => selection.clear();

  const clearAnnotations = (): void => store.clear();

  const getAnnotationById = (id: string): E | undefined => {
    const annotation = store.getAnnotation(id);
    return annotation && serialize(annotation);
  }

  const getAnnotations = () => store.getAnnotations().map(serialize);

  const getSelected = () => (selection.selected ?? [])
    .map(({ id }) => store.getAnnotation(id)!)
    .filter(Boolean)
    .map(serialize);

  const loadAnnotations = async (url: string, replace = true): Promise<E[]> => {
    const response = await fetch(url);
    if (!response.ok)
      throw new Error(`Failed to load annotations from ${url}: ${response.status} ${response.statusText}`);

    const annotations = await response.json() as E[];
    setAnnotations(annotations, replace);
    return annotations;
  }

  const removeAnnotation = (id: string): E | undefined => {
    const annotation = getAnnotationById(id);
    store.deleteAnnotation(id);
    return annotation;
  }

  const parseAnnotations = (annotations: E[]): I[] => {
    if (adapter) {
      const { parsed, failed } = adapter.parseAll
        ? adapter.parseAll(annotations)
        : parseAll(adapter)(annotations);

      if (failed.length > 0)
        console.warn(`Discarded ${failed.length} invalid annotations`, failed);

      return parsed;
    }

    return annotations as unknown as I[];
  }

  const setAnnotations = (annotations: E[], replace = true): void => {
    if (replace)
      store.replaceAnnotations(parseAnnotations(annotations), Origin.REMOTE);
    else 
      store.upsertAnnotations(parseAnnotations(annotations), Origin.REMOTE);
  }

  const setSelected = (arg?: string | string[], editable?: boolean) => {
    if (arg) {
      selection.setSelected(arg, editable);
    } else {
      selection.clear();
    }
  }

  const setUserSelectAction = (action: UserSelectActionExpression<E>) => {
    selection.setUserSelectAction(action);
  }

  const updateAnnotation = (input: E): E => {
    const annotation = parse(input);
    if (!annotation)
      throw new Error('Cannot update annotation: failed to parse input');

    const previous = store.getAnnotation(annotation.id);
    if (!previous)
      throw new Error(`Cannot update annotation ${annotation.id} - does not exist`);

    const result = serialize(previous);
    store.updateAnnotation(annotation);
    return result;
  }

  // Note that we don't spread the undoStack - it has a .destroy()
  // method that would likely get overwritten by other Annotator implementations
  // if people are not careful.
  return { 
    addAnnotation,
    cancelSelected,
    canRedo: undoStack.canRedo,
    canUndo: undoStack.canUndo,
    clearAnnotations,
    getAnnotationById,
    getAnnotations,
    getHistory: undoStack.getHistory,
    getSelected,
    loadAnnotations,
    redo: undoStack.redo,
    removeAnnotation,
    setAnnotations,
    setSelected,
    setUserSelectAction,
    undo: undoStack.undo,
    updateAnnotation
  }

}
