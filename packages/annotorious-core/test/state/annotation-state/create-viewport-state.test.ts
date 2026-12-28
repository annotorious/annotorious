import { describe, expect, it, vi } from 'vitest';
import { createAnnotationStateStore, createAnnotationStore } from '../../../src/state';
import type { RuntimeAnnotation } from '../../../src/model';

describe('viewport state', () => {
  it('is exposed on the annotation state, and notifies composed state listeners', () => {
    const state = createAnnotationStateStore(createAnnotationStore<RuntimeAnnotation>());
    expect(state.viewport.get()).toEqual([]);

    const onChange = vi.fn();
    const unsubscribe = state.subscribe(onChange);
    expect(onChange).not.toHaveBeenCalled();

    state.viewport.set(['annotation-1']);
    expect(state.viewport.get()).toEqual(['annotation-1']);
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith({ type: 'viewport', inViewport: ['annotation-1'] });

    unsubscribe();
    state.viewport.set([]);
    expect(onChange).toHaveBeenCalledOnce();

    state.destroy();
  });

  it('stops notifying composed state listeners when the state is destroyed', () => {
    const state = createAnnotationStateStore(createAnnotationStore<RuntimeAnnotation>());
    const onChange = vi.fn();
    state.subscribe(onChange);

    state.destroy();
    state.viewport.set(['annotation-1']);
    expect(onChange).not.toHaveBeenCalled();
  });
});
