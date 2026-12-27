import type { LifecycleEvents } from '@annotorious/core';

/** Props shared by all annotation layer components **/

export interface AnnotationDataProps<E> {

  /** Controlled mode **/
  annotations?: E[];

  /** Uncontrolled mode **/
  defaultAnnotations?: E[];

  /** Callback: works in both modes **/
  onAnnotationsChange?(annotations: E[]): void;

}

export interface AnnotatorEventProps<E> {

  onClickAnnotation?: LifecycleEvents<E>['clickAnnotation'];

  onCreateAnnotation?: LifecycleEvents<E>['createAnnotation'];

  onDeleteAnnotation?: LifecycleEvents<E>['deleteAnnotation'];

  onMouseEnterAnnotation?: LifecycleEvents<E>['mouseEnterAnnotation'];

  onMouseLeaveAnnotation?: LifecycleEvents<E>['mouseLeaveAnnotation'];

  onSelectionChange?: LifecycleEvents<E>['selectionChanged'];

  onUpdateAnnotation?: LifecycleEvents<E>['updateAnnotation'];

  // TODO onViewportIntersect, once annotators expose viewport state

}
