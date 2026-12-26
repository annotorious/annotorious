import { describe, expect, it } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../../src/model';
import { createAnnotationStore, createSelectionState } from '../../../src/state';

const buildAnnotation = (id: string): RuntimeAnnotation => ({
  id,
  target: { selector: {}, annotationId: id },
  bodies: []
});

describe('selection state', () => {
  it('removes annotations from the selection when deleted', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const annotation = buildAnnotation('annotation-1');
    store.addAnnotation(annotation);

    const selection = createSelectionState<RuntimeAnnotation, unknown>(store);
    selection.userSelect(annotation.id);
    expect(selection.isSelected(annotation.id)).toBe(true);

    store.updateAnnotation({ ...annotation, properties: { changed: true } });
    expect(selection.isSelected(annotation.id)).toBe(true);

    store.deleteAnnotation(annotation.id);
    expect(selection.isEmpty()).toBe(true);

    selection.destroy();
  });

  it('unsubscribes from the store when destroyed', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const annotation = buildAnnotation('annotation-1');
    store.addAnnotation(annotation);

    const selection = createSelectionState<RuntimeAnnotation, unknown>(store);
    selection.userSelect(annotation.id);
    selection.destroy();

    store.deleteAnnotation(annotation.id);
    expect(selection.isSelected(annotation.id)).toBe(true);
  });

});
