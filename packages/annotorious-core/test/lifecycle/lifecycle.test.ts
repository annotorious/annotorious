import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FormatAdapter, RuntimeAnnotation } from '../../src/model';
import { createLifecycleObserver } from '../../src/lifecycle';
import { 
  createAnnotationStateStore, 
  createAnnotationStore, 
  createUndoStack, 
  Origin, 
  type AnnotationStore,
  type AnnotationStateStore, 
} from '../../src/state';

const makeAnnotation = (id: string, selector: unknown = {}): RuntimeAnnotation => ({
  id,
  target: { selector, annotationId: id },
  bodies: []
});

const createHarness = () => {
  const store = createAnnotationStore<RuntimeAnnotation>();
  const state = createAnnotationStateStore(store);
  const undoStack = createUndoStack(store);

  const lifecycle = createLifecycleObserver(store, state, undoStack);

  return {
    cleanup: () => {
      lifecycle.destroy();
      state.destroy();
      undoStack.destroy();
    },
    hover: state.hover,
    lifecycle,
    selection: state.selection,
    state,
    store,
    undoStack
  };
};

const assertAdapterRequiredForExternalTypes = (
  store: AnnotationStore<RuntimeAnnotation>,
  state: AnnotationStateStore<RuntimeAnnotation, { key: string }>,
  undoStack: ReturnType<typeof createUndoStack<RuntimeAnnotation>>
) => {
  // @ts-expect-error an adapter is required for external types
  createLifecycleObserver(store, state, undoStack);
};

void assertAdapterRequiredForExternalTypes;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lifecycle observer', () => {
  it('emits local annotation changes and ignores remote changes', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const onCreate = vi.fn();
    lifecycle.on('createAnnotation', onCreate);

    store.addAnnotation(makeAnnotation('local'));
    store.addAnnotation(makeAnnotation('remote'), Origin.REMOTE);
    await vi.advanceTimersByTimeAsync(1);

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith(makeAnnotation('local'));
    cleanup();
  });

  it('emits creation when a local draft is promoted', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const onCreate = vi.fn();
    const annotation = makeAnnotation('promoted');
    lifecycle.on('createAnnotation', onCreate);

    const draft = store.startDraft({
      target: { selector: { x: 1 } },
      bodies: []
    });
    store.completeDraft(draft.draftId);
    store.promoteDraft(draft.draftId, annotation);
    await vi.advanceTimersByTimeAsync(1);

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith(annotation);
    cleanup();
  });

  it('serializes annotation payloads for lifecycle callbacks', async () => {
    vi.useFakeTimers();
    type ExternalAnnotation = { key: string };
    const store = createAnnotationStore<RuntimeAnnotation>();

    const adapter: FormatAdapter<RuntimeAnnotation, ExternalAnnotation> = {
      parse: external => ({ parsed: makeAnnotation(external.key) }),
      serialize: annotation => ({ key: annotation.id })
    };

    const state = createAnnotationStateStore<RuntimeAnnotation, ExternalAnnotation>(store);
    const undoStack = createUndoStack(store);
    const lifecycle = createLifecycleObserver(store, state, undoStack, adapter);

    const onCreate = vi.fn();
    lifecycle.on('createAnnotation', onCreate);

    store.addAnnotation(makeAnnotation('annotation-1'));
    await vi.advanceTimersByTimeAsync(1);

    expect(onCreate).toHaveBeenCalledWith({ key: 'annotation-1' });

    lifecycle.destroy();
    state.destroy();
    undoStack.destroy();
  });

  it('skips events for annotations the adapter does not support, but emits all others', async () => {
    vi.useFakeTimers();
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    type ExternalAnnotation = { key: string };
    const store = createAnnotationStore<RuntimeAnnotation>();

    const adapter: FormatAdapter<RuntimeAnnotation, ExternalAnnotation> = {
      parse: external => ({ parsed: makeAnnotation(external.key) }),
      serialize: annotation => {
        if (annotation.id === 'unsupported') throw new Error('Unsupported');
        return { key: annotation.id };
      }
    };

    const state = createAnnotationStateStore<RuntimeAnnotation, ExternalAnnotation>(store);
    const undoStack = createUndoStack(store);
    const lifecycle = createLifecycleObserver(store, state, undoStack, adapter);

    const onCreate = vi.fn();
    lifecycle.on('createAnnotation', onCreate);

    store.addAnnotation(makeAnnotation('unsupported'));
    store.addAnnotation(makeAnnotation('supported'));
    await vi.advanceTimersByTimeAsync(1);

    expect(onCreate.mock.calls).toEqual([[{ key: 'supported' }]]);
    expect(logError).toHaveBeenCalledOnce();

    logError.mockRestore();
    lifecycle.destroy();
    state.destroy();
    undoStack.destroy();
  });

  it('emits the annotations in the viewport, skipping IDs that no longer exist', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, state, store } = createHarness();
    const annotation = makeAnnotation('annotation-1');
    const onIntersect = vi.fn();
    lifecycle.on('viewportIntersect', onIntersect);

    store.addAnnotation(annotation);
    state.viewport.set(['annotation-1', 'missing']);
    await vi.advanceTimersByTimeAsync(1);

    expect(onIntersect).toHaveBeenCalledOnce();
    expect(onIntersect).toHaveBeenCalledWith([annotation]);
    cleanup();
  });

  it('emits a leave event with the last known annotation when it is deleted', async () => {
    vi.useFakeTimers();
    const { cleanup, hover, lifecycle, store } = createHarness();
    const annotation = makeAnnotation('annotation-1');
    const onLeave = vi.fn();
    lifecycle.on('mouseLeaveAnnotation', onLeave);

    store.addAnnotation(annotation);
    hover.set(annotation.id);
    store.deleteAnnotation(annotation.id);
    await vi.advanceTimersByTimeAsync(1);

    expect(onLeave).toHaveBeenCalledWith(annotation);
    cleanup();
  });

  it('debounces target updates for selected and unselected annotations', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const original = makeAnnotation('annotation-1');
    const otherOriginal = makeAnnotation('annotation-2');
    const firstUpdate = makeAnnotation('annotation-1', { changed: 'first' });
    const updated = makeAnnotation('annotation-1', { changed: 'last' });
    const otherUpdated = makeAnnotation('annotation-2', { changed: true });
    const onUpdate = vi.fn();
    lifecycle.on('updateAnnotation', onUpdate);

    store.addAnnotation(original, Origin.REMOTE);
    store.addAnnotation(otherOriginal, Origin.REMOTE);
    store.updateAnnotation(firstUpdate);
    store.updateAnnotation(otherUpdated);
    await vi.advanceTimersByTimeAsync(250);
    store.updateAnnotation(updated);

    expect(onUpdate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1001);

    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledWith(updated, original);
    expect(onUpdate).toHaveBeenCalledWith(otherUpdated, otherOriginal);
    cleanup();
  });

  it('emits body changes immediately and reports only the later target change at idle', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const original = makeAnnotation('annotation-1');
    const body = {
      id: 'body-1',
      annotationId: original.id,
      value: 'comment'
    };
    const bodyAndTargetChanged: RuntimeAnnotation = {
      ...original,
      target: { ...original.target, selector: { moved: true } },
      bodies: [body]
    };
    const updates: Array<[RuntimeAnnotation, RuntimeAnnotation]> = [];
    lifecycle.on('updateAnnotation', (current, previous) => updates.push([current, previous]));

    store.addAnnotation(original, Origin.REMOTE);
    store.updateAnnotation(bodyAndTargetChanged);
    await vi.advanceTimersByTimeAsync(1);

    expect(updates).toEqual([[bodyAndTargetChanged, original]]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(updates).toHaveLength(2);
    expect(updates[1]).toEqual([
      bodyAndTargetChanged,
      { ...original, bodies: [body] }
    ]);

    cleanup();
  });

  it('flushes pending target changes as soon as the annotation is deselected', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, selection, store } = createHarness();
    const original = makeAnnotation('annotation-1');
    const updated = makeAnnotation('annotation-1', { moved: true });
    const onUpdate = vi.fn();
    lifecycle.on('updateAnnotation', onUpdate);

    store.addAnnotation(original, Origin.REMOTE);
    selection.setSelected(original.id);
    store.updateAnnotation(updated);
    selection.clear();
    await vi.advanceTimersByTimeAsync(1);

    expect(onUpdate).toHaveBeenCalledWith(updated, original);
    cleanup();
  });

  it('debounces annotation property changes without relying on target diff metadata', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const original = makeAnnotation('annotation-1');
    const updated = { ...original, properties: { label: 'changed' } };
    const onUpdate = vi.fn();
    lifecycle.on('updateAnnotation', onUpdate);

    store.addAnnotation(original, Origin.REMOTE);
    store.updateAnnotation(updated);
    await vi.advanceTimersByTimeAsync(1001);

    expect(onUpdate).toHaveBeenCalledWith(updated, original);
    cleanup();
  });

  it('discards a pending update when the annotation is deleted', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const annotation = makeAnnotation('annotation-1');
    const updated = makeAnnotation('annotation-1', { changed: true });
    const events: string[] = [];
    lifecycle.on('updateAnnotation', () => events.push('update'));
    lifecycle.on('deleteAnnotation', () => events.push('delete'));

    store.addAnnotation(annotation, Origin.REMOTE);
    store.updateAnnotation(updated);
    store.deleteAnnotation(annotation.id);
    await vi.advanceTimersByTimeAsync(1);

    expect(events).toEqual(['delete']);
    cleanup();
  });

  it('ignores remote annotation updates', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const annotation = makeAnnotation('annotation-1');
    const onUpdate = vi.fn();
    lifecycle.on('updateAnnotation', onUpdate);

    store.addAnnotation(annotation, Origin.REMOTE);
    store.updateAnnotation(makeAnnotation(annotation.id, { remote: true }), Origin.REMOTE);
    await vi.advanceTimersByTimeAsync(251);

    expect(onUpdate).not.toHaveBeenCalled();
    cleanup();
  });

  it('unsubscribes and cancels pending updates when destroyed', async () => {
    vi.useFakeTimers();
    const { cleanup, lifecycle, store } = createHarness();
    const annotation = makeAnnotation('annotation-1');
    const onUpdate = vi.fn();
    lifecycle.on('updateAnnotation', onUpdate);

    store.addAnnotation(annotation, Origin.REMOTE);
    store.updateAnnotation(makeAnnotation(annotation.id, { changed: true }));
    lifecycle.destroy();
    await vi.advanceTimersByTimeAsync(251);

    expect(onUpdate).not.toHaveBeenCalled();
    cleanup();
  });
});
