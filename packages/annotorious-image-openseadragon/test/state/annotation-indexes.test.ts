import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore } from '@annotorious/core-image';
import type { RuntimeImageAnnotation } from '@annotorious/core-image';
import { buildAnnotationIndexes } from '../../src/state/annotation-indexes';

const pointAnnotation = (id: string, source: string, x: number): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: {
    annotationId: id,
    source,
    selector: {
      type: 'POINT',
      geometry: { x, y: 10, bounds: { minX: x, minY: 10, maxX: x, maxY: 10 } }
    }
  }
});

/** Not an image annotation, e.g. added by a plugin **/
const customAnnotation = (id: string): RuntimeAnnotation => ({
  id,
  bodies: [],
  target: { annotationId: id, selector: { from: 'first', to: 'second' } }
});

describe('per-image annotation indexes', () => {
  it('ignores annotations that are not image annotations', () => {
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const resolveSource = vi.fn((source: string | undefined) => source ?? 'slide-a');
    const indexes = buildAnnotationIndexes(store, resolveSource);
    const ids = () => indexes.all('slide-a').map(target => target.annotationId);

    store.addAnnotation(customAnnotation('custom'));
    store.updateAnnotation({ ...customAnnotation('custom'), properties: { label: 'changed' } });
    indexes.rebuild('slide-a');
    expect(ids()).toEqual([]);
    // Custom annotations don't count as source-less image annotations
    expect(resolveSource).not.toHaveBeenCalled();

    store.upsertAnnotations([customAnnotation('other'), pointAnnotation('first', 'slide-a', 10)]);
    expect(ids()).toEqual(['first']);

    // Type changes
    store.updateAnnotation(pointAnnotation('custom', 'slide-a', 20));
    expect(ids().sort()).toEqual(['custom', 'first']);
    store.updateAnnotation(customAnnotation('custom'));
    expect(ids()).toEqual(['first']);

    store.deleteAnnotation('custom');
    store.clear();
    expect(ids()).toEqual([]);
    indexes.destroy();
  });

  it('keeps annotations isolated by source and tracks later store changes', () => {
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    store.addAnnotation(pointAnnotation('first', 'slide-a', 10));
    store.addAnnotation(pointAnnotation('second', 'slide-b', 20));

    const indexes = buildAnnotationIndexes(store);
    indexes.rebuild('slide-a');
    indexes.rebuild('slide-b');

    expect(indexes.all('slide-a').map(target => target.annotationId)).toEqual(['first']);
    expect(indexes.all('slide-b').map(target => target.annotationId)).toEqual(['second']);

    store.addAnnotation(pointAnnotation('third', 'slide-a', 30));
    expect(indexes.all('slide-a').map(target => target.annotationId).sort()).toEqual(['first', 'third']);

    indexes.destroy();
  });

  it('indexes source-less annotations for the resolved image and rebuilds when it changes', () => {
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const annotation = pointAnnotation('first', 'unused', 10);
    const { source: _source, ...target } = annotation.target;
    store.addAnnotation({ ...annotation, target });
    let defaultSource: string | undefined = 'slide-a';
    const indexes = buildAnnotationIndexes(store, source => source ?? defaultSource);
    indexes.rebuild('slide-a');
    expect(indexes.all('slide-a').map(target => target.annotationId)).toEqual(['first']);

    defaultSource = undefined;
    indexes.rebuild('slide-a');
    expect(indexes.all('slide-a')).toEqual([]);
    indexes.destroy();
  });

  it('indexes changes under the source-less default without treating it as unresolved', () => {
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    let available = true;
    const indexes = buildAnnotationIndexes(store, source => source === undefined
      ? available ? undefined : null
      : source);
    const annotation = pointAnnotation('first', 'unused', 10);
    const { source: _source, ...target } = annotation.target;
    store.addAnnotation({ ...annotation, target });
    expect(indexes.get(undefined)?.getAt(10, 10, 1)).toHaveLength(1);

    available = false;
    indexes.rebuild(undefined);
    expect(indexes.all(undefined)).toEqual([]);
    available = true;
    indexes.rebuild(undefined);
    expect(indexes.all(undefined)).toHaveLength(1);
    store.deleteAnnotation('first');
    expect(indexes.all(undefined)).toEqual([]);
    indexes.destroy();
  });
});
