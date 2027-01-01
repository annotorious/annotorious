import type { Annotation, AnnotationFilter, LifecycleEvents, SelectorOf, UserOf } from '@annotorious/core';
import type { AnnotoriousImageOpts, DrawingTool, ImageAnnotation } from '@annotorious/core-image';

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

}

/** Props shared by all annotation layer components **/
export interface AnnotationLayerProps<I extends Annotation = ImageAnnotation, E = I>
  extends AnnotoriousImageOpts<I, E>, AnnotationDataProps<E>, AnnotatorEventProps<E> {

  filter?: AnnotationFilter<SelectorOf<I>, UserOf<I>>;

  tool?: DrawingTool;

  /** @default an anonymous guest, with a random ID **/
  user?: UserOf<I> | undefined;

  /** @default true **/
  visible?: boolean;

}
