import { createRoot, flush } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { createAnnotationStateStore, type RuntimeDraftAnnotation } from '@annotorious/core';
import { createEditorRegistry, createImageAnnotationStore, type RuntimeImageAnnotation, type Shape } from '@annotorious/core-image';
import { createEditors } from '../../src/primitives/create-editors';

const point: Shape = {
  type: 'POINT',
  geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
};

const ellipse: Shape = {
  type: 'ELLIPSE',
  geometry: { cx: 10, cy: 10, rx: 5, ry: 5, bounds: { minX: 5, minY: 5, maxX: 15, maxY: 15 } }
};

describe('image editor selection', () => {
  it('tracks editable selections with registered editors as shapes and selection change', () => {
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    const annotation: RuntimeImageAnnotation = {
      id: 'a', bodies: [], target: { annotationId: 'a', source: 'image', selector: point }
    };
    store.addAnnotation(annotation);

    createRoot(dispose => {
      const editors = createEditors(store, state, createEditorRegistry());

      flush();
      state.selection.setSelected('a', false);
      flush();
      expect(editors()).toHaveLength(0);

      state.selection.setSelected('a', true);
      flush();
      expect(editors().map(item => item.annotation.id)).toEqual(['a']);

      store.updateTarget({ ...annotation.target, selector: ellipse });
      flush();
      expect(editors()).toHaveLength(0);

      store.updateTarget({ ...annotation.target, selector: point });
      flush();
      expect(editors().map(item => item.annotation.id)).toEqual(['a']);

      state.selection.clear();
      flush();
      expect(editors()).toHaveLength(0);
      dispose();
    });
    state.destroy();
  });
});
