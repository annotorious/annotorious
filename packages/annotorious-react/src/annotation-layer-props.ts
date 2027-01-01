import type { AnnotationFilter, LifecycleEvents, User } from '@annotorious/core';
import type { AnnotoriousImageOpts, DrawingTool, ImageAnnotation, Shape } from '@annotorious/core-image';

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

/** Props shared by all annotation layer components **/
export interface AnnotationLayerProps<I extends ImageAnnotation = ImageAnnotation, E = I>
  extends AnnotoriousImageOpts<I, E>, AnnotationDataProps<E>, AnnotatorEventProps<E> {

  filter?: AnnotationFilter<Shape>;

  tool?: DrawingTool;

  /** @default an anonymous guest, with a random ID **/
  user?: User | undefined;

  /** @default true **/
  visible?: boolean;

}
