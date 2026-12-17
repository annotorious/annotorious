import { describe, expect, it } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '../../../src/model';
import { createAnnotationStore, createHoverState } from '../../../src/state';

const buildAnnotation = (value: string): RuntimeAnnotation => ({
  id: 'annotation-1',
  target: { selector: {}, annotationId: 'annotation-1' },
  bodies: [{ id: 'body-1', annotationId: 'annotation-1', value }]
});

describe('hover state', () => {
  it('clears the hovered ID when its annotation is deleted', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const hover = createHoverState(store);
    store.addAnnotation(buildAnnotation('initial'));
    hover.set('annotation-1');

    store.updateAnnotation(buildAnnotation('updated'));
    expect(hover.current).toBe('annotation-1');

    store.deleteAnnotation('annotation-1');
    expect(hover.current).toBeNull();

    hover.destroy();
  });

  it('unsubscribes from the store when destroyed', () => {
    const store = createAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const hover = createHoverState(store);
    store.addAnnotation(buildAnnotation('initial'));
    hover.set('annotation-1');

    hover.destroy();
    store.deleteAnnotation('annotation-1');

    expect(hover.current).toBe('annotation-1');
  });
});
