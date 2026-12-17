import RBush from 'rbush';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { computeArea, intersects } from '@annotorious/core-image';
import type { RuntimeImageAnnotationTarget } from '@annotorious/core-image';
import type { Bounds } from '@annotorious/core-image';
import type { StoreChangeEvent } from '@annotorious/core';
import type { RuntimeDraftAnnotation } from '@annotorious/core';

interface IndexedTarget {

  minX: number;

  minY: number;

  maxX: number;

  maxY: number;

  target: RuntimeImageAnnotationTarget;

}

export type AnnotationIndexes = ReturnType<typeof buildAnnotationIndexes>;

const buildAnnotationIndex = () => {
  const tree = new RBush<IndexedTarget>();
  const byId = new Map<string, IndexedTarget>();

  const remove = (target: RuntimeImageAnnotationTarget) => {
    const indexed = byId.get(target.annotationId);
    if (!indexed) return;
    tree.remove(indexed);
    byId.delete(target.annotationId);
  }

  const insert = (target: RuntimeImageAnnotationTarget) => {
    remove(target);
    const { minX, minY, maxX, maxY } = target.selector.geometry.bounds;
    const indexed = { minX, minY, maxX, maxY, target };
    tree.insert(indexed);
    byId.set(target.annotationId, indexed);
  }

  const set = (targets: RuntimeImageAnnotationTarget[], replace = true) => {
    if (replace) {
      tree.clear();
      byId.clear();
    }

    const batch = new Map(targets.map(target => {
      const { minX, minY, maxX, maxY } = target.selector.geometry.bounds;
      return [target.annotationId, { minX, minY, maxX, maxY, target }];
    }));

    batch.forEach((item, id) => {
      remove(item.target);
      byId.set(id, item);
    });
    tree.load([...batch.values()]);
  }

  const getIntersecting = (bounds: Bounds) =>
    tree.search(bounds).map(item => item.target);

  const all = () => [...byId.values()].map(item => item.target);

  const getAt = (x: number, y: number, buffer: number) =>
    tree.search({
      minX: x - buffer,
      minY: y - buffer,
      maxX: x + buffer,
      maxY: y + buffer
    })
      .map(item => item.target)
      .filter(target => intersects(target.selector, x, y, buffer))
      .sort((a, b) => computeArea(a.selector) - computeArea(b.selector));

  return { all, getAt, getIntersecting, insert, remove, set };
}

// TODO: The image annotation store also maintains a global spatial index.
// We're currently duplicating this in buildAnnotationIndex. We should
// eventually reuse it.
export const buildAnnotationIndexes = (
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  resolveSource: (source: string | undefined) => string | undefined | null = source => source ?? null
) => {
  const indexes = new Map<string | undefined, ReturnType<typeof buildAnnotationIndex>>();

  const indexFor = (source: string | undefined) => {
    let index = indexes.get(source);
    if (!index) {
      index = buildAnnotationIndex();
      indexes.set(source, index);
    }
    return index;
  }

  const onChange = (event: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>) => {
    const changes = event.changes;
    const created = changes.created || [];

    const createdBySource = new Map<string | undefined, RuntimeImageAnnotationTarget[]>();

    created.forEach(annotation => {
      const source = resolveSource(annotation.target.source);
      if (source === null) return;
      const targets = createdBySource.get(source) || [];
      targets.push(annotation.target);
      createdBySource.set(source, targets);
    });

    createdBySource.forEach((targets, source) => indexFor(source).set(targets, false));

    (changes.updated || []).forEach(({ oldValue, newValue }) => {
      const oldSource = resolveSource(oldValue.target.source);
      const newSource = resolveSource(newValue.target.source);

      if (oldSource !== null)
        indexFor(oldSource).remove(oldValue.target);
      if (newSource !== null)
        indexFor(newSource).insert(newValue.target);
    });

    (changes.deleted || []).forEach(annotation => {
      const source = resolveSource(annotation.target.source);
      if (source !== null)
        indexFor(source).remove(annotation.target);
    });
  }

  store.observe(onChange);

  const rebuild = (source: string | undefined) =>
    indexFor(source).set(store.getAnnotations()
      .filter(annotation => resolveSource(annotation.target.source) === source)
      .map(annotation => annotation.target));

  const destroy = () => {
    store.unobserve(onChange);
    indexes.clear();
  };

  return {
    all: (source: string | undefined) => indexes.get(source)?.all() || [],
    destroy,
    get: (source: string | undefined) => indexes.get(source),
    indexFor,
    rebuild
  };
}
