import { describe, expect, it } from 'vitest';
import type {
  RuntimeAnnotation,
  RuntimeDraftAnnotation
} from '@annotorious/core';
import type { RuntimeImageAnnotation } from '../../src/model';
import { createImageAnnotationStore } from '../../src/state';

const rectangle = (id: string, x = 0, w = 10): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: {
    annotationId: id,
    selector: {
      type: 'RECTANGLE',
      geometry: {
        x, y: 0, w, h: 10,
        bounds: { minX: x, minY: 0, maxX: x + w, maxY: 10 }
      }
    }
  }
});

describe('createImageAnnotationStore', () => {
  it('indexes created, updated and deleted image annotations', () => {
    const store = createImageAnnotationStore();

    store.addAnnotation(rectangle('a'));
    expect(store.getAt(5, 5)?.id).toBe('a');
    expect(store.getIntersecting(0, 0, 20, 10).map(a => a.id)).toEqual(['a']);

    const a = store.getAnnotation('a')!;
    store.updateAnnotation({
      ...a,
      target: { ...a.target, selector: {
        type: 'RECTANGLE',
        geometry: {
          x: 50, y: 0, w: 10, h: 10,
          bounds: { minX: 50, minY: 0, maxX: 60, maxY: 10 }
        }
      } }
    });

    expect(store.getAt(5, 5)).toBeUndefined();
    expect(store.getAt(55, 5)?.id).toBe('a');

    store.deleteAnnotation('a');
    expect(store.getAt(55, 5)).toBeUndefined();
  });

  it('indexes a draft promoted without an annotation payload', () => {
    const store = createImageAnnotationStore();
    const draft = store.startDraft({
      draftId: 'draft-1',
      target: { selector: rectangle('example').target.selector },
      bodies: []
    });

    const promoted = store.promoteDraft(draft.draftId);
    expect(store.getAt(5, 5)?.id).toBe(promoted.id);
  });

  it('filters hit tests and returns all hits when requested', () => {
    const store = createImageAnnotationStore();
    store.addAnnotation(rectangle('large', 0, 20));
    store.addAnnotation(rectangle('small', 5, 10));

    expect(store.getAt(10, 5)?.id).toBe('small');
    expect(store.getAt(10, 5, a => a.id === 'large')?.id).toBe('large');
    expect(store.getAt(10, 5, undefined, 0, true).map(a => a.id))
      .toEqual(['small', 'large']);
  });

  it('hit-tests a point using the supplied image-space buffer', () => {
    const store = createImageAnnotationStore();
    store.addAnnotation({
      id: 'point',
      bodies: [],
      target: {
        annotationId: 'point',
        selector: {
          type: 'POINT',
          geometry: { x: 10, y: 20, bounds: { minX: 10, minY: 20, maxX: 10, maxY: 20 } }
        }
      }
    });

    expect(store.getAt(13, 20, undefined, 4)?.id).toBe('point');
    expect(store.getAt(15, 20, undefined, 4)).toBeUndefined();
  });

  it('returns the annotations intersecting a viewport region', () => {
    const store = createImageAnnotationStore();
    store.addAnnotation(rectangle('left', 0, 10));
    store.addAnnotation(rectangle('right', 20, 10));

    expect(store.getIntersecting(15, 0, 10, 10).map(a => a.id)).toEqual(['right']);
  });

  it('ignores non-image targets in the spatial index', () => {
    const store = createImageAnnotationStore<
      RuntimeAnnotation,
      RuntimeDraftAnnotation
    >();

    store.addAnnotation({
      id: 'host',
      bodies: [],
      target: { annotationId: 'host', selector: { x: 5, y: 5 } }
    });

    expect(store.getAt(5, 5)).toBeUndefined();
    expect(store.getIntersecting(0, 0, 10, 10)).toEqual([]);
  });
});
