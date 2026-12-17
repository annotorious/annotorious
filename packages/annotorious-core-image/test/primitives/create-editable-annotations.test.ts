import { describe, expect, it } from 'vitest';
import { createRoot, flush } from 'solid-js';
import { createSelectionState, type AnnotationStateStore } from '@annotorious/core';
import { createEditableAnnotations } from '../../src/primitives';
import { createImageAnnotationStore } from '../../src/state';
import type { Rectangle, RuntimeImageAnnotation } from '../../src/model';

const rectangle = (x = 0): Rectangle => ({
  type: 'RECTANGLE',
  geometry: { x, y: 0, w: 10, h: 10, bounds: { minX: x, minY: 0, maxX: x + 10, maxY: 10 } }
});

const setup = () => {
  const store = createImageAnnotationStore();
  const selection = createSelectionState(store);
  const state = { selection } as AnnotationStateStore<RuntimeImageAnnotation>;

  store.addAnnotation({ id: 'a', bodies: [], target: { annotationId: 'a', selector: rectangle() } });

  return createRoot(dispose => ({
    store, selection, dispose,
    editable: createEditableAnnotations(store, state)
  }));
};

describe('createEditableAnnotations', () => {
  it('follows selection and updates', () => {
    const { store, selection, editable, dispose } = setup();

    selection.setSelected('a');
    flush();
    expect(editable().map(a => a.id)).toEqual(['a']);

    const a = store.getAnnotation('a')!;
    store.updateAnnotation({ ...a, target: { ...a.target, selector: rectangle(50) } });
    flush();
    expect(editable()[0]?.target.selector).toEqual(rectangle(50));

    selection.clear();
    flush();
    expect(editable()).toEqual([]);
    dispose();
  });

  it('ignores non-editable selections', () => {
    const { selection, editable, dispose } = setup();

    selection.setSelected('a', false);
    flush();
    expect(editable()).toEqual([]);
    dispose();
  });
});