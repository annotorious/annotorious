import RBush from 'rbush';
import type { RuntimeAnnotationTarget } from '@annotorious/core';
import { computeArea, intersects, isImageAnnotationTarget } from '../model';
import type { RuntimeImageAnnotationTarget } from '../model';

interface IndexedTarget<T extends RuntimeImageAnnotationTarget> {

  minX: number;

  minY: number;

  maxX: number;

  maxY: number;

  target: T;

}

export type SpatialTree<T extends RuntimeImageAnnotationTarget = RuntimeImageAnnotationTarget> = ReturnType<typeof createSpatialTree<T>>;

export const createSpatialTree = <T extends RuntimeImageAnnotationTarget = RuntimeImageAnnotationTarget>() => {
  const tree = new RBush<IndexedTarget<T>>();

  const index = new Map<string, IndexedTarget<T>>();

  // In case the host app injects any custom annotations, the
  // spatial tree should simply ignore them.
  const isIndexable = (target: RuntimeAnnotationTarget): target is T =>
    target.annotationId !== undefined && isImageAnnotationTarget(target);

  const toIndexed = (target: T): IndexedTarget<T> => {
    const { minX, minY, maxX, maxY } = target.selector.geometry.bounds;
    return { minX, minY, maxX, maxY, target };
  }

  const removeById = (id: string) => {
    const item = index.get(id);
    if (item) {
      tree.remove(item);
      index.delete(id);
    }
  }

  /** Public API **/

  const all = () => [...index.values()].map(item => item.target);
  
  const clear = () => {
    tree.clear();
    index.clear();
  }

  const insert = (target: RuntimeAnnotationTarget) => {
    if (!isIndexable(target)) return;

    // RBUsh would keep two entries per ID!
    removeById(target.annotationId); 

    const item = toIndexed(target);
    tree.insert(item);
    index.set(target.annotationId, item);
  }

  const remove = (target: RuntimeAnnotationTarget) => {
    if (!isIndexable(target)) return;
    removeById(target.annotationId);
  }

  const update = (previous: RuntimeAnnotationTarget, updated: RuntimeAnnotationTarget) => {
    remove(previous);
    insert(updated);
  }

  const set = (targets: RuntimeAnnotationTarget[], replace: boolean = true) => {
    if (replace)
      clear();

    // If an ID occurs twice in the batch, the last one wins
    const batch = new Map(targets.filter(isIndexable).map(t => [t.annotationId, toIndexed(t)]));

    batch.forEach((item, id) => {
      removeById(id);
      index.set(id, item);
    });

    tree.load([...batch.values()]);
  };

  const getAt = (x: number, y: number, buffer: number = 0): T[] =>
    tree.search({
      minX: x - buffer,
      minY: y - buffer,
      maxX: x + buffer,
      maxY: y + buffer
    }).map(item => item.target)
      // Exact hit test on shape
      .filter(({ selector }) => intersects(selector, x, y, buffer))
      // Smallest shape first
      .sort((a, b) => computeArea(a.selector) - computeArea(b.selector));

  const getIntersecting = (x: number, y: number, width: number, height: number): T[] =>
    tree.search({
      minX: x,
      minY: y,
      maxX: x + width,
      maxY: y + height
    }).map(item => item.target);

  const size = () => index.size;

  return {
    all,
    clear,
    getAt,
    getIntersecting,
    insert,
    remove,
    set,
    size,
    update
  };

}