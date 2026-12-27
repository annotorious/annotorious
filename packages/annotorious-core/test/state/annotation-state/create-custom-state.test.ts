import { describe, expect, it, vi } from 'vitest';
import { createAnnotationStore, createAnnotationStateStore } from '../../../src/state';
import type { RuntimeAnnotation } from '../../../src/model';

const buildAnnotation = (id: string): RuntimeAnnotation => ({
  id,
  target: { selector: {}, annotationId: id },
  bodies: []
});

describe('custom annotation state', () => {
  it('stores values by annotation and notifies composed state listeners', () => {
    type Custom = { highlighted: boolean };
    const store = createAnnotationStore<RuntimeAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation, Custom>(store);
    const onChange = vi.fn();
    state.subscribe(onChange);

    store.addAnnotation(buildAnnotation('annotation-1'));
    state.custom.set('annotation-1', { highlighted: true });

    expect(state.custom.get('annotation-1')).toEqual({ highlighted: true });
    expect(state.get('annotation-1')).toEqual({
      selected: false,
      hovered: false,
      custom: { highlighted: true }
    });
    expect(onChange.mock.calls.map(([change]) => change.type)).toEqual(['custom']);
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'custom',
      id: 'annotation-1',
      value: { highlighted: true },
      removed: false
    });

    state.hover.set('annotation-1');
    state.selection.setSelected('annotation-1');
    expect(onChange.mock.calls.map(([change]) => change.type))
      .toEqual(['custom', 'hover', 'selection']);
    expect(state.get('annotation-1')).toEqual({
      selected: true,
      hovered: true,
      custom: { highlighted: true }
    });

    store.deleteAnnotation('annotation-1');
    expect(state.custom.get('annotation-1')).toBeUndefined();
    expect(state.get('annotation-1')).toEqual({
      selected: false,
      hovered: false
    });
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'custom',
      id: 'annotation-1',
      value: undefined,
      removed: true
    });

    state.destroy();
    state.hover.set('after-destroy');
    expect(onChange).toHaveBeenCalledTimes(6);

    // Subscribing after destroy is a no-op
    const unsubscribe = state.subscribe(onChange);
    state.hover.set('after-destroy-2');
    expect(onChange).toHaveBeenCalledTimes(6);
    expect(() => unsubscribe()).not.toThrow();
  });

  it('supports removing and clearing values without emitting unchanged removals', () => {
    const store = createAnnotationStore<RuntimeAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation, string>(store);
    const onChange = vi.fn();
    const unsubscribe = state.custom.listen(onChange);

    state.custom.remove('missing');
    state.custom.set('one', 'first');
    state.custom.set('two', 'second');
    state.custom.clear();

    expect(state.custom.current.size).toBe(0);
    expect(onChange.mock.calls.map(([change]) => [change.id, change.removed])).toEqual([
      ['one', false],
      ['two', false],
      ['one', true],
      ['two', true]
    ]);

    unsubscribe();
    state.destroy();
  });
});
