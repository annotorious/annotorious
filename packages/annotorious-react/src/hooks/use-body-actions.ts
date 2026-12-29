import { useMemo } from 'react';
import type { AnnotationBody, AnyAnnotator } from '@annotorious/core';
import { useAnnotator } from './use-annotator';

export interface BodyActions {

  /** `id`, `created` and `creator` are filled in automatically **/
  addBody(body: Partial<AnnotationBody>): void;

  deleteBody(bodyId: string): void;

  /** Merges `changes` into the body. `modified` and `modifiedBy` are filled in automatically. **/
  updateBody(bodyId: string, changes: Partial<AnnotationBody>): void;

}

const warn = (message: string) => console.warn(`[@annotorious/react] ${message}`);

/**
 * Returns functions to add, update and delete the bodies of an annotation, as the 
 * current user. The functions are stable across re-renders. If the annotation or body
 * doesn't exist, they log a warning and do nothing else.
 * 
 * Bodies are always core `AnnotationBody` objects, even if the annotator uses 
 * a format adapter.
 * 
 * @example const { addBody, updateBody, deleteBody } = useBodyActions(annotation.id);
 */
export const useBodyActions = (annotationId: string | undefined): BodyActions => {
  const anno = useAnnotator<AnyAnnotator>();

  return useMemo(() => {
    const getBody = (bodyId: string) => {
      const body = anno?.store.getBody(bodyId);
      return body?.annotationId === annotationId ? body : undefined;
    }

    return {
      addBody: body => {
        if (!anno || annotationId === undefined || !anno.store.getAnnotation(annotationId))
          return warn(`Cannot add body - annotation ${annotationId} does not exist`);

        anno.store.addBody({
          ...body,
          id: body.id ?? crypto.randomUUID(),
          annotationId,
          created: body.created ?? new Date().toISOString(),
          creator: anno.getUser()
        });
      },

      deleteBody: bodyId => {
        const current = getBody(bodyId);
        if (!anno || !current)
          return warn(`Cannot delete body ${bodyId} - does not exist on annotation ${annotationId}`);

        anno.store.deleteBody({ id: bodyId, annotationId: current.annotationId });
      },

      updateBody: (bodyId, changes) => {
        const current = getBody(bodyId);
        if (!anno || !current)
          return warn(`Cannot update body ${bodyId} - does not exist on annotation ${annotationId}`);

        anno.store.updateBody({ id: bodyId, annotationId: current.annotationId }, {
          ...current,
          ...changes,
          id: changes.id ?? bodyId,
          annotationId: current.annotationId,
          modified: new Date().toISOString(),
          modifiedBy: anno.getUser()
        });
      }
    };
  }, [anno, annotationId]);
}
