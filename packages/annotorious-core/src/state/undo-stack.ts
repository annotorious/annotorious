import { createNanoEvents, type Unsubscribe } from 'nanoevents';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../model';
import type { AnnotationStore } from './annotation-store';
import { mergeAnnotationChanges, mergeChanges, Origin } from './annotation-store-observer';
import type { AnnotationChanges, StoreChangeEvent, Update } from './annotation-store-observer';

// Duration with fast successive changes get merged 
// with the last event in the stack, rather than getting stacked
// as a new undo/redo step.
const DEBOUNCE = 250;

export interface UndoStack<T extends RuntimeAnnotation> {

  canRedo(): boolean;

  canUndo(): boolean;

  destroy(): void;

  getHistory(): History<T>;

  on<E extends keyof UndoStackEvents<T>>(event: E, callback: UndoStackEvents<T>[E]): Unsubscribe;

  undo(): void;

  redo(): void;

}

export interface UndoStackEvents<T extends RuntimeAnnotation> {

  redo(change: AnnotationChanges<T>): void;

  undo(change: AnnotationChanges<T>): void;

}

export interface History<T extends RuntimeAnnotation> {

  changes: AnnotationChanges<T>[];
  
  pointer: number;

}

export const createUndoStack = <
  T extends RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(store: AnnotationStore<T, D>, history?: History<T>): UndoStack<T> => {

  const emitter = createNanoEvents<UndoStackEvents<T>>();

  const changeStack: AnnotationChanges<T>[] = history?.changes || [];

  let pointer = history ? history.pointer : - 1;

  let muteEvents = false;

  let lastEvent: number | undefined;

  const onChange = (event: StoreChangeEvent<T, D>) => {
    if (muteEvents)
      return;

    // History tracks annotation changes, not draft lifecycle events.
    const { created, updated, deleted } = event.changes;
    if (!created.length && !updated.length && !deleted.length)
      return;

    const changes: AnnotationChanges<T> = { created, updated, deleted };

    const now = performance.now();
    const canMerge = lastEvent !== undefined &&
      now - lastEvent <= DEBOUNCE &&
      changeStack.length > 0 &&
      pointer === changeStack.length - 1;

    if (canMerge) {
      const merged = mergeAnnotationChanges(changeStack[pointer]!, changes);

      const noChange = !merged.created?.length && !merged.updated?.length && !merged.deleted?.length;
      if (noChange) {
        changeStack.splice(pointer, 1);
        pointer -= 1;
        lastEvent = undefined;
        return;
      }
      
      changeStack[pointer] = merged;
    } else {
      changeStack.splice(pointer + 1);
      changeStack.push(changes);
      pointer = changeStack.length - 1;
    }

    lastEvent = now;
  }

  store.observe(onChange, { origin: Origin.LOCAL });

  const undoCreated = (created?: T[]) =>
    created && created.length > 0 && store.deleteAnnotations(created.map(({ id }) => id));

  const redoCreated = (created?: T[]) =>
    created && created.length > 0 && store.upsertAnnotations(created);

  const undoUpdated = (updated?: Update<T>[]) =>
    updated && updated.length > 0 && store.updateAnnotations(updated.map(({ oldValue }) => oldValue));
      
  const redoUpdated = (updated?: Update<T>[]) =>
    updated && updated.length > 0 && store.updateAnnotations(updated.map(({ newValue }) => newValue));

  const undoDeleted = (deleted?: T[]) =>
    deleted && deleted.length > 0 && store.upsertAnnotations(deleted);

  const redoDeleted = (deleted?: T[]) =>
    deleted && deleted.length > 0 && store.deleteAnnotations(deleted.map(({ id }) => id));

  const undo = () => {
    if (pointer > -1) {
      muteEvents = true;

      const { created, updated, deleted } = changeStack[pointer]!;

      try {
        undoCreated(created);
        undoUpdated(updated);
        undoDeleted(deleted);
      } finally {
        muteEvents = false;
        lastEvent = undefined;
      }

      emitter.emit('undo', changeStack[pointer]!);

      pointer -= 1;
    }
  }

  const canUndo = () => pointer > -1;

  const redo = () => {
    if (changeStack.length - 1 > pointer) {
      muteEvents = true;

      const { created, updated, deleted } = changeStack[pointer + 1]!;

      try {
        redoCreated(created);
        redoUpdated(updated);
        redoDeleted(deleted);
      } finally {
        muteEvents = false;
        lastEvent = undefined;
      }

      emitter.emit('redo', changeStack[pointer + 1]!);

      pointer += 1;
    }
  }

  const canRedo = () => changeStack.length - 1 > pointer;

  const destroy = () => store.unobserve(onChange);

  const getHistory = () => ({ changes: [...changeStack], pointer });

  const on = <E extends keyof UndoStackEvents<T>>(event: E, callback: UndoStackEvents<T>[E]) => 
    emitter.on(event, callback);

  return {
    canRedo,
    canUndo,
    destroy,
    getHistory,
    on,
    redo,
    undo
  }

}
