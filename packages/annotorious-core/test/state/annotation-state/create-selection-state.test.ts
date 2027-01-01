import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../../src/model';
import { createAnnotationStore, createSelectionState, UserSelectAction } from '../../../src/state';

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

  it('serializes annotations only if the select action is a function', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const annotation = buildAnnotation('annotation-1');
    store.addAnnotation(annotation);

    const serialize = vi.fn(({ id }: RuntimeAnnotation) => ({ key: id }));
    const adapter = { parse: ({ key }: { key: string }) => ({ parsed: buildAnnotation(key) }), serialize };

    const selection = createSelectionState(store, UserSelectAction.SELECT, adapter);
    selection.setSelected(annotation.id);
    expect(selection.selected).toEqual([{ id: annotation.id, editable: false }]);
    expect(serialize).not.toHaveBeenCalled();

    const action = vi.fn(() => UserSelectAction.EDIT);
    selection.setUserSelectAction(action);
    expect(action).toHaveBeenCalledWith({ key: annotation.id });
    expect(selection.selected).toEqual([{ id: annotation.id, editable: true }]);

    selection.destroy();
  });
});
