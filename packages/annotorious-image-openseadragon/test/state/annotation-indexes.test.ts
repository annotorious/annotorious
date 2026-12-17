import { describe, expect, it } from 'vitest';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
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

describe('per-image annotation indexes', () => {
  it('keeps annotations isolated by source and tracks later store changes', () => {
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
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
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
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
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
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
