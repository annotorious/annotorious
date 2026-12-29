import type { Annotation, AnnotationBody } from '@annotorious/core';

/** 
 * Props passed to the content of an annotation popup.
 * 
 * Body changes are written to the annotator store right away. Bodies are always
 * core `AnnotationBody` objects, even if the annotator uses a format adapter.
 */
export interface PopupProps<E = Annotation> {

  /** The selected annotation, in the annotator's external format **/
  annotation: E;

  editable?: boolean;

  /** The event that caused the selection. Undefined for programmatic selection. **/
  event?: PointerEvent | KeyboardEvent;

  /** `id`, `created` and `creator` are filled in automatically **/
  onCreateBody(body: Partial<AnnotationBody>): void;

  onDeleteBody(id: string): void;

  /** Merges `next` into the current body. `modified` and `modifiedBy` are filled in automatically. **/
  onUpdateBody(current: { id: string }, next: Partial<AnnotationBody>): void;

}
