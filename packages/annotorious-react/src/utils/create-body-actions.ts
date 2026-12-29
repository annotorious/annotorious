import type { AnyAnnotator } from '@annotorious/core';
import type { PopupProps } from '../popup-props';

/** Callbacks for editing the bodies of a single annotation, as the current user **/
export const createBodyActions = (
  anno: AnyAnnotator, 
  annotationId: string
): Pick<PopupProps, 'onCreateBody' | 'onDeleteBody' | 'onUpdateBody'> => ({
  onCreateBody: body => anno.store.addBody({
    ...body,
    id: body.id ?? crypto.randomUUID(),
    annotationId,
    created: body.created ?? new Date().toISOString(),
    creator: anno.getUser()
  }),

  onDeleteBody: id => anno.store.deleteBody({ id, annotationId }),

  onUpdateBody: ({ id }, next) => {
    // Merge into the stored body: `current` may be in an external format
    const stored = anno.store.getBody(id);
    if (!stored) {
      console.warn(`[@annotorious/react] Cannot update body ${id} - does not exist`);
      return;
    }

    anno.store.updateBody({ id, annotationId }, {
      ...stored,
      ...next,
      id: next.id ?? id,
      annotationId,
      modified: new Date().toISOString(),
      modifiedBy: anno.getUser()
    });
  }
});
