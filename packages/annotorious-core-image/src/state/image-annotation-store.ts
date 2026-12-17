import { createAnnotationStore } from '@annotorious/core';
import { createSpatialTree } from './spatial-tree';
import type { 
  AnnotationFilter, 
  AnnotationStore, 
  RuntimeAnnotation, 
  RuntimeDraftAnnotation, 
  SelectorOf
} from '@annotorious/core';
import type {
   RuntimeImageAnnotationTarget, 
   RuntimeDraftImageAnnotation, 
   RuntimeImageAnnotation 
} from '../model';

export type ImageAnnotationStore<
  I extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> = AnnotationStore<I, D> & {

  getAt(x: number, y: number, filter?: AnnotationFilter<SelectorOf<I>>, buffer?: number, all?: false): I | undefined;
  getAt(x: number, y: number, filter: AnnotationFilter<SelectorOf<I>> | undefined, buffer: number | undefined, all: true): I[];

  getIntersecting(x: number, y: number, width: number, height: number): I[];

}

export const createImageAnnotationStore = <
  I extends RuntimeAnnotation = RuntimeImageAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftImageAnnotation
>(): ImageAnnotationStore<I, D> => {
  const store = createAnnotationStore<I, D>();
  const tree = createSpatialTree<RuntimeImageAnnotationTarget>();

  store.observe(({ changes }) => {
    tree.set((changes.created || []).map(a => a.target), false);
    
    (changes.deleted || []).forEach(a => tree.remove(a.target));
    
    (changes.updated || []).forEach(({ oldValue, newValue }) =>
      tree.update(oldValue.target, newValue.target));
  });

  function getAt(x: number, y: number, filter?: AnnotationFilter<SelectorOf<I>>, buffer?: number, all?: false): I | undefined;
  function getAt(x: number, y: number, filter: AnnotationFilter<SelectorOf<I>> | undefined, buffer: number | undefined, all: true): I[];
  function getAt(x: number, y: number, filter?: AnnotationFilter<SelectorOf<I>>, buffer?: number, all = false): I | undefined | I[] {
    const targets = tree.getAt(x, y, buffer);

    if (filter) {
      // Resolve annotations first, so we can filter
      const annotations = targets
        .map(t => store.getAnnotation(t.annotationId))
        .filter((a): a is I => !!a && filter(a));
        
      return all ? annotations: annotations[0];
    } else {
      if (all) {
        return targets
          .map(t => store.getAnnotation(t.annotationId))
          .filter((a): a is I => !!a);
      } else {
        const top = targets[0];
        return top ? store.getAnnotation(top.annotationId) : undefined;
      }
    }
  }

  const getIntersecting = (x: number, y: number, width: number, height: number) =>
    tree.getIntersecting(x, y, width, height)
      .map(target => store.getAnnotation(target.annotationId))
      .filter((a): a is I => !!a); // Race conditions may have deleted annotations concurrently

  return {
    ...store,
    getAt,
    getIntersecting
  }
}