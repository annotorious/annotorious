import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../src/model';
import { createAnnotationStore, createUndoStack } from '../../src/state';

const buildAnnotation = (id: string, value: string): RuntimeAnnotation => ({
  id,
  target: { selector: { x: 1, y: 2 }, annotationId: id },
  bodies: [{ id: `${id}-body`, annotationId: id, value }]
});

describe('undo stack', () => {
  it('records annotation changes, ignores draft changes, and replays snapshots', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

    const original = buildAnnotation('annotation-1', 'original');
    const removed = buildAnnotation('annotation-2', 'removed');
    const updated = buildAnnotation('annotation-1', 'updated');
    const created = buildAnnotation('annotation-3', 'created');

    store.addAnnotation(original);
    store.addAnnotation(removed);

    const undoStack = createUndoStack<RuntimeAnnotation>(store);

    store.startDraft({
      draftId: 'draft-1',
      target: { selector: { x: 3, y: 4 } },
      bodies: []
    });

    expect(undoStack.getHistory().changes).toEqual([]);

    store.replaceAnnotations([updated, created]);

    const history = undoStack.getHistory();
    expect(history.changes).toHaveLength(1);

    undoStack.undo();
    expect(store.getAnnotations()).toEqual([original, removed]);
    expect(undoStack.getHistory().changes).toEqual(history.changes);
    expect(undoStack.getHistory().pointer).toBe(-1);

    undoStack.redo();
    expect(store.getAnnotations()).toEqual([updated, created]);
    expect(undoStack.getHistory().changes).toEqual(history.changes);
    expect(undoStack.getHistory().pointer).toBe(0);

    undoStack.destroy();
  });

  it('records draft promotion as a creation for undo and redo', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

    const undoStack = createUndoStack(store);

    const draft = store.startDraft({
      target: { selector: { x: 1, y: 2 } },
      bodies: []
    });

    store.completeDraft(draft.draftId);

    const promoted = buildAnnotation('promoted', 'shape');

    store.promoteDraft(draft.draftId, promoted);
    expect(undoStack.getHistory().changes).toEqual([
      { created: [promoted], deleted: [], updated: [] }
    ]);

    const updated = buildAnnotation('promoted', 'updated');
    store.updateAnnotation(updated);
    expect(undoStack.getHistory().changes).toEqual([
      { created: [updated], deleted: [], updated: [] }
    ]);

    undoStack.undo();
    expect(store.getAnnotation(promoted.id)).toBeUndefined();
    expect(store.getDraft(draft.draftId)).toBeUndefined();

    undoStack.redo();
    expect(store.getAnnotation(promoted.id)).toEqual(updated);
    expect(store.getDraft(draft.draftId)).toBeUndefined();

    undoStack.destroy();
  });

  it('restores the original annotation after a batched deletion and recreation', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const original = buildAnnotation('annotation-1', 'original');
    const replacement = buildAnnotation('annotation-1', 'replacement');
    store.addAnnotation(original);
    const undoStack = createUndoStack(store);

    store.deleteAnnotation(original.id);
    store.addAnnotation(replacement);
    undoStack.undo();
    expect(store.getAnnotation(original.id)).toEqual(original);

    undoStack.redo();
    expect(store.getAnnotation(original.id)).toEqual(replacement);
    undoStack.destroy();
  });

  it('removes a fully reversed update from undo history', () => {
    const time = vi.spyOn(performance, 'now').mockReturnValue(1);
    try {
      const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
      const original = buildAnnotation('annotation-1', 'original');
      store.addAnnotation(original);
      const undoStack = createUndoStack(store);

      store.updateAnnotation(buildAnnotation('annotation-1', 'changed'));
      store.updateAnnotation(buildAnnotation('annotation-1', 'original'));
      expect(undoStack.canUndo()).toBe(false);
      expect(undoStack.getHistory()).toEqual({ changes: [], pointer: -1 });
      undoStack.destroy();
    } finally {
      time.mockRestore();
    }
  });

  it('keeps a merged body in the index after merge, undo and redo', () => {
    // Redo applies the update before the deletion, so that both annotations briefly share the body
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
      const a = buildAnnotation('a', 'a');
      const b = buildAnnotation('b', 'b');
      store.addAnnotation(a);
      store.addAnnotation(b);
      const undoStack = createUndoStack(store);

      store.deleteAnnotation('b');
      store.updateAnnotation({ ...a, bodies: [...a.bodies, ...b.bodies] });
      expect(store.getBody('b-body')?.annotationId).toBe('a');

      undoStack.undo();
      expect(store.getBody('b-body')?.annotationId).toBe('b');

      undoStack.redo();
      expect(store.getAnnotations().map(({ id }) => id)).toEqual(['a']);
      expect(store.getBody('b-body')?.annotationId).toBe('a');
      undoStack.destroy();
    } finally {
      error.mockRestore();
    }
  });
});
