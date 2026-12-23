import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../../src/model';
import { createAnnotationStateStore, createAnnotationStore, createSelectionState, UserSelectAction } from '../../../src/state';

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

  it('reports user select action changes to composed state listeners', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    store.addAnnotation(buildAnnotation('annotation-1'));

    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    const onChange = vi.fn();
    state.subscribe(onChange);

    expect(state.selection.evalSelectAction(store.getAnnotation('annotation-1')!)).toBe(UserSelectAction.EDIT);

    state.selection.setUserSelectAction(UserSelectAction.NONE);

    expect(state.selection.userSelectAction).toBe(UserSelectAction.NONE);
    expect(state.selection.evalSelectAction(store.getAnnotation('annotation-1')!)).toBe(UserSelectAction.NONE);
    expect(onChange.mock.calls.map(([change]) => change.type)).toContain('userSelectAction');

    state.destroy();
  });

});
