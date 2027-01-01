import type { Shape } from './shape';
import type { 
  Annotation, 
  AnnotationTarget, 
  DraftAnnotation, 
  RuntimeAnnotation, 
  RuntimeAnnotationTarget, 
  RuntimeDraftAnnotation, 
  RuntimeDraftAnnotationTarget, 
  User 
} from '@annotorious/core';

export interface ImageAnnotation<G extends Shape = Shape, U extends User = User> extends Annotation<G, U> {

  target: ImageAnnotationTarget<G, U>;

}

export interface DraftImageAnnotation<G extends Shape = Shape, U extends User = User> extends DraftAnnotation<G, U> {

  target: ImageAnnotationTarget<G, U>;

}

/**
 * An image annotation target with a geometry as its selector. `source` 
 * can be used to identify which image the geometry is relative to, in a 
 * multi-image annotation implementation. 
 */
export interface ImageAnnotationTarget<G extends Shape = Shape, U extends User = User> extends AnnotationTarget<G, U> {

  source?: string;

}

export interface RuntimeImageAnnotation<G extends Shape = Shape, U extends User = User> extends RuntimeAnnotation<G, U> {

  target: RuntimeImageAnnotationTarget<G, U>;

}

export interface RuntimeDraftImageAnnotation<G extends Shape = Shape, U extends User = User> extends RuntimeDraftAnnotation<G, U> {

  target: RuntimeDraftImageAnnotationTarget<G, U>;

} 

export interface RuntimeImageAnnotationTarget<G extends Shape = Shape, U extends User = User>
  extends ImageAnnotationTarget<G, U>, RuntimeAnnotationTarget<G, U> { }

export interface RuntimeDraftImageAnnotationTarget<G extends Shape = Shape, U extends User = User>
  extends ImageAnnotationTarget<G, U>, RuntimeDraftAnnotationTarget<G, U> { }

export const isImageAnnotationTarget = <T extends AnnotationTarget>(
  target: T
): target is T & ImageAnnotationTarget => {
  const selector = (target as AnnotationTarget<Partial<Shape>>)?.selector;
  return typeof selector === 'object' && selector?.type !== undefined && selector.geometry?.bounds !== undefined;
}

export const isImageAnnotation = <T extends Annotation>(a: T): a is T & ImageAnnotation => 
  isImageAnnotationTarget(a.target);
