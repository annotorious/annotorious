import { afterEach, describe, it, expect, vi } from 'vitest';
import { createStore, createUndoStack } from '../../src/state';

describe('createUndoStack', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([0, 180, 250, 280])('should start an undo step at %i ms and merge rapid changes', now => {
    vi.spyOn(performance, 'now').mockReturnValue(now);
    const store = createStore();
    const stack = createUndoStack(store);

    store.addAnnotation({ id: 'first' });
    expect(stack.canUndo()).toBe(true);

    store.addAnnotation({ id: 'second' });
    stack.undo();
    expect(store.all()).toHaveLength(0);
  });
});
