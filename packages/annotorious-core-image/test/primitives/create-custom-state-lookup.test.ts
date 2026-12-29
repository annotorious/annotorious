import { describe, expect, it } from 'vitest';
import { createMemo, createRoot, flush } from 'solid-js';
import { createAnnotationStateStore } from '@annotorious/core';
import { createCustomStateLookup } from '../../src/primitives';
import { createImageAnnotationStore } from '../../src/state';

describe('createCustomStateLookup', () => {
  it('only notifies readers of the changed ID', () => {
    const state = createAnnotationStateStore(createImageAnnotationStore());
    state.custom.set('a', 'initial');

    const runs = { a: 0, b: 0 };

    const { a, b, dispose } = createRoot(dispose => {
      const get = createCustomStateLookup(state);
      return {
        dispose,
        a: createMemo(() => { runs.a++; return get('a'); }),
        b: createMemo(() => { runs.b++; return get('b'); })
      };
    });

    flush();
    expect(a()).toBe('initial');
    expect(b()).toBeUndefined();

    const before = { ...runs };
    const value = { score: 1 };
    state.custom.set('b', value);
    flush();
    expect(b()).toBe(value);
    expect(runs).toEqual({ a: before.a, b: before.b + 1 });

    state.custom.clear();
    flush();
    expect(a()).toBeUndefined();
    expect(b()).toBeUndefined();

    dispose();
  });
});
