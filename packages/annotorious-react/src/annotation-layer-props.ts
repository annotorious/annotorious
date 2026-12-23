import type { LifecycleEvents } from '@annotorious/core';

// Props shared by the annotation layer components of all implementations
// (e.g. <OpenSeadragonAnnotationLayer>, later <ImageAnnotationLayer>).

/** Controlled vs. uncontrolled annotation data. */
export interface AnnotationDataProps<E> {

  /**
   * Controlled mode: the annotations to display. The parent owns the data, and
   * must update this prop in response to `onAnnotationsChange`. Changes the 
   * parent doesn't apply are reverted. Not compatible with realtime sync: 
   * use the uncontrolled mode and the annotation store for that.
   */
  annotations?: E[];

  /** Uncontrolled mode: annotations to load once, when the annotator is created. */
  defaultAnnotations?: E[];

  /**
   * Called with all annotations after every committed local change (create, 
   * update, delete, undo/redo). In-progress drawing (drafts) is not reported.
   * Works in both modes.
   */
  onAnnotationsChange?(annotations: E[]): void;

}

/** Lifecycle events as React callback props. */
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
