import { dequal } from 'dequal/lite';
import type { Annotation, FormatAdapter, RuntimeAnnotation, SelectorOf, UserOf } from '../model';
import type { LifecycleEvents } from './lifecycle-events';
import {
  Origin,
  type AnnotationStore, 
  type AnnotationStateStore, 
  type StoreChangeEvent, 
  type UndoStack, 
  type ViewportObserver, 
  type StoreChanges
} from '../state';

const UPDATE_DEBOUNCE_MS = 1000;

type LifecycleEmitter<I extends RuntimeAnnotation> = {

  (event: 'clickAnnotation', annotation: I, originalEvent: PointerEvent): void;

  (event: 'createAnnotation' | 'deleteAnnotation' | 'mouseEnterAnnotation' | 'mouseLeaveAnnotation', annotation: I): void;
  
  (event: 'selectionChanged' | 'viewportIntersect', annotations: I[]): void;
  
  (event: 'updateAnnotation', annotation: I, previous: I): void;

}

type PendingEmission<I extends RuntimeAnnotation> = {

  event: keyof LifecycleEvents;

  arg0: I | I[];

  arg1?: I | PointerEvent;

}

export type Lifecycle<I extends RuntimeAnnotation, E> = {

  on<T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]): void;

  off<T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]): void;

  emit: LifecycleEmitter<I>;

  destroy(): void;

}

export function createLifecycleObserver<I extends RuntimeAnnotation>(
  store: AnnotationStore<I>,
  state: AnnotationStateStore<I, Annotation<SelectorOf<I>, UserOf<I>>>,
  undoStack: UndoStack<I>,
  viewport?: ViewportObserver
): Lifecycle<I, I>;

export function createLifecycleObserver<I extends RuntimeAnnotation, E>(
  store: AnnotationStore<I>,
  state: AnnotationStateStore<I, E>,
  undoStack: UndoStack<I>,
  viewport: ViewportObserver | undefined,
  adapter: FormatAdapter<I, E> | undefined
): Lifecycle<I, E>;

export function createLifecycleObserver<I extends RuntimeAnnotation, E>(
  store: AnnotationStore<I>,
  state: AnnotationStateStore<I, E>,
  undoStack: UndoStack<I>,
  viewport?: ViewportObserver | undefined,
  adapter?: FormatAdapter<I, E> | undefined
): Lifecycle<I, E> {
  const { hover, selection } = state;

  const listeners = new Map<keyof LifecycleEvents<E>, Set<LifecycleEvents<E>[keyof LifecycleEvents<E>]>>();
  const pending = new Map<string, I>();
  const pendingEmissions: PendingEmission<I>[] = [];

  let emissionTimeout: ReturnType<typeof setTimeout> | undefined;
  let idleTimeout: ReturnType<typeof setTimeout> | undefined;
  let currentHover: { id: string, annotation: I } | undefined;
  let destroyed = false;

  const on = <T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]) => {
    let eventListeners = listeners.get(event);
    if (!eventListeners) {
      eventListeners = new Set();
      listeners.set(event, eventListeners);
    }

    eventListeners.add(callback as LifecycleEvents<E>[keyof LifecycleEvents<E>]);
  };

  const off = <T extends keyof LifecycleEvents<E>>(event: T, callback: LifecycleEvents<E>[T]) => {
    listeners.get(event)?.delete(callback as LifecycleEvents<E>[keyof LifecycleEvents<E>]);
  };

  const serialize = (annotation: I): E =>
    adapter ? adapter.serialize(annotation) : annotation as unknown as E;

  const flushEmissions = () => {
    emissionTimeout = undefined;
    
    const queued = pendingEmissions.splice(0, pendingEmissions.length);

    queued.forEach(({ event, arg0, arg1 }) => {
      const callbacks = listeners.get(event as keyof LifecycleEvents<E>);
      if (!callbacks?.size)
        return;

      const serialized0 = Array.isArray(arg0)
        ? arg0.map(serialize)
        : serialize(arg0 as I);

      const isPointerEvent = typeof PointerEvent !== 'undefined' && arg1 instanceof PointerEvent;
      const serialized1 = isPointerEvent
        ? arg1
        : arg1
          ? serialize(arg1 as I)
          : undefined;

      callbacks.forEach(callback => {
        try {
          Reflect.apply(
            callback,
            undefined,
            serialized1 === undefined ? [serialized0] : [serialized0, serialized1]
          );
        } catch (error) {
          console.error(`Error in '${String(event)}' listener:`, error);
        }
      });
    });

    if (pendingEmissions.length > 0 && emissionTimeout === undefined) {
      emissionTimeout = setTimeout(flushEmissions, 1);
    }
  }

  const emit = ((
    event: keyof LifecycleEvents<E>,
    arg0: I | I[],
    arg1?: I | PointerEvent
  ) => {
    const callbacks = listeners.get(event);
    if (!callbacks?.size)
      return;

    pendingEmissions.push({
      event,
      arg0,
      ...(arg1 === undefined ? {} : { arg1 })
    });

    if (emissionTimeout === undefined)
      emissionTimeout = setTimeout(flushEmissions, 1);
  }) as LifecycleEmitter<I>;

  const flush = (id: string) => {
    const baseline = pending.get(id);
    pending.delete(id);
    if (!baseline)
      return;

    const current = store.getAnnotation(id);
    if (current && !dequal(baseline, current))
      emit('updateAnnotation', current, baseline);
  }

  const flushAll = () => {
    idleTimeout = undefined;
    [...pending.keys()].forEach(flush);
  }

  const scheduleIdleFlush = () => {
    if (idleTimeout !== undefined)
      clearTimeout(idleTimeout);
    idleTimeout = setTimeout(flushAll, UPDATE_DEBOUNCE_MS);
  }

  const unsubscribeSelection = selection.subscribe(({ selected }) => {
    const selectedIds = new Set(selected.map(({ id }) => id));

    [...pending.keys()]
      .filter(id => !selectedIds.has(id))
      .forEach(flush);

    const snapshot = selected
      .map(({ id }) => pending.get(id) || store.getAnnotation(id))
      .filter((annotation): annotation is I => annotation !== undefined);
      
    emit('selectionChanged', snapshot);
  });

  const unsubscribeHover = hover.subscribe(id => {
    if (id === currentHover?.id) {
      const annotation = id ? store.getAnnotation(id) : undefined;
      if (id && annotation)
        currentHover = { id, annotation };
      return;
    }

    if (currentHover)
      emit('mouseLeaveAnnotation', currentHover.annotation);

    const annotation = id ? store.getAnnotation(id) : undefined;
    if (id && annotation) {
      currentHover = { id, annotation };
      emit('mouseEnterAnnotation', annotation);
    } else {
      currentHover = undefined;
    }
  });

  const unsubscribeViewport = viewport ? viewport.subscribe(ids => {
    const visible = ids
      .map(id => store.getAnnotation(id))
      .filter((annotation): annotation is I => annotation !== undefined);
    emit('viewportIntersect', visible);
  }) : undefined;

  const onLocalStoreChange = (event: StoreChangeEvent<I>) => {
    const { created = [], deleted = [], updated = [] } = event.changes;

    if (created.length || deleted.length || updated.length)
      scheduleIdleFlush();

    created.forEach(annotation => emit('createAnnotation', annotation));

    deleted.forEach(annotation => {
      pending.delete(annotation.id);
      emit('deleteAnnotation', annotation);
    });

    updated.forEach(update => {
      const { oldValue, newValue, bodiesCreated, bodiesDeleted, bodiesUpdated } = update;
      const hasBodyChange = Boolean(
        bodiesCreated?.length || bodiesDeleted?.length || bodiesUpdated?.length
      );

      if (hasBodyChange) {
        emit('updateAnnotation', newValue, oldValue);

        const baseline = pending.get(oldValue.id);
        if (baseline)
          pending.set(oldValue.id, { ...baseline, bodies: newValue.bodies });
      }

      const oldValueWithCurrentBodies = { ...oldValue, bodies: newValue.bodies };
      const hasOtherChanges = !dequal(oldValueWithCurrentBodies, newValue);
      if (hasOtherChanges && !pending.has(oldValue.id)) {
        pending.set(oldValue.id, hasBodyChange
          ? { ...oldValue, bodies: newValue.bodies }
          : oldValue);
      }
    });
  }

  const onRemoteStoreChange = (event: StoreChangeEvent<I>) => {
    (event.changes.updated || []).forEach(({ oldValue, newValue }) => {
      if (pending.has(oldValue.id))
        pending.set(oldValue.id, newValue);
    });
  }

  store.observe(onLocalStoreChange, { origin: Origin.LOCAL });
  store.observe(onRemoteStoreChange, { origin: Origin.REMOTE });

  const onUndoOrRedo = (changes: StoreChanges<I>) => {
    (changes.updated || []).forEach(({ oldValue }) => {
      const id = oldValue.id;
      if (pending.has(id))
        flush(id);
    });
  }

  const unsubscribeUndo = undoStack.on('undo', onUndoOrRedo);
  const unsubscribeRedo = undoStack.on('redo', onUndoOrRedo);

  const destroy = () => {
    if (destroyed)
      return;

    destroyed = true;
    if (idleTimeout !== undefined)
      clearTimeout(idleTimeout);
    if (emissionTimeout !== undefined)
      clearTimeout(emissionTimeout);
    pending.clear();
    pendingEmissions.length = 0;
    unsubscribeSelection();
    unsubscribeHover();
    unsubscribeViewport?.();
    store.unobserve(onLocalStoreChange);
    store.unobserve(onRemoteStoreChange);
    unsubscribeUndo();
    unsubscribeRedo();
    listeners.clear();
  };

  return { on, off, emit, destroy };
}
