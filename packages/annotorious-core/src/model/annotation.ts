import type { User } from './user';

/**
 * Core annotation type of the public API
 *
 * @typeParam S - Selector type
 * @typeParam U - User type
 */
export interface Annotation<S = unknown, U extends User = User> {

  id: string;

  draftId?: never;

  target: AnnotationTarget<S, U>;

  bodies: AnnotationBody<U>[];

  properties?: Record<string, unknown>;

}

/**
 * An annotation that is being composed, locally or collaboratively
 */
export interface DraftAnnotation<S = unknown, U extends User = User> {

  draftId: string;

  id?: never;

  target: AnnotationTarget<S, U>;

  bodies: AnnotationBody<U>[];

  properties?: Record<string, unknown>;

}

/**
 * Normalized form of an {@link Annotation} in the store at runtime
 */
export interface RuntimeAnnotation<S = unknown, U extends User = User> extends Annotation<S, U> {

  target: RuntimeAnnotationTarget<S, U>;

  bodies: RuntimeAnnotationBody<U>[];

}

/**
 * Normalized form of a {@link DraftAnnotation} at runtime
 */
export interface RuntimeDraftAnnotation<S = unknown, U extends User = User> extends DraftAnnotation<S, U> {

  target: RuntimeDraftAnnotationTarget<S, U>;

  bodies: RuntimeDraftAnnotationBody<U>[];

}

export interface AnnotationTarget<S = unknown, U extends User = User> {

  selector: S;

  creator?: U;

  /** ISO 8601, UTC **/
  created?: string; 

  modifiedBy?: U;

  /** ISO 8601, UTC **/
  modified?: string;

}

export interface RuntimeAnnotationTarget<S = unknown, U extends User = User> extends AnnotationTarget<S, U> {

  annotationId: string;

}

export interface RuntimeDraftAnnotationTarget<S = unknown, U extends User = User> extends AnnotationTarget<S, U> {

  draftId: string;

}

export interface AnnotationBody<U extends User = User> {

  id: string;

  type?: string;

  purpose?: AnnotationPurpose;

  value?: string;

  creator?: U;

  /** ISO 8601, UTC **/
  created?: string;

  modifiedBy?: U;

  /** ISO 8601, UTC **/
  modified?: string;

}

export interface RuntimeAnnotationBody<U extends User = User> extends AnnotationBody<U> {

  annotationId: string;

}

export interface RuntimeDraftAnnotationBody<U extends User = User> extends AnnotationBody<U> {

  draftId: string;

}

export type SelectorOf<I extends Annotation | RuntimeAnnotation> = I['target']['selector'];

export type UserOf<I extends Annotation | RuntimeAnnotation> = NonNullable<I['target']['creator']>;

/**
 * The normalized form that a given annotation type has in the store. Keeps custom properties. 
 * In a union (e.g. of image annotations, and annotations added by a plugin) each type is
 * converted separately, so that they can still be told apart.
 *
 * Note that `I` needs to come last. Otherwise, callbacks (as in `bodies.map(...)`) get
 * bodies without `annotationId`.
 */
export type RuntimeOf<I extends Annotation> = {

  target: { annotationId: string };

  bodies: (I['bodies'][number] & { annotationId: string })[];

} & I;

/**
 * Predefined purposes from the W3C Web Annotation Data Model
 *
 * @see https://www.w3.org/TR/annotation-model/#motivation-and-purpose
 */
export const PurposeValues = [ 
  'assessing',
  'bookmarking',
  'classifying',
  'commenting',
  'describing',
  'editing',
  'highlighting',
  'identifying',
  'linking',
  'moderating',
  'questioning',
  'replying',
  'tagging'
] as const;

/**
 * A predefined or custom annotation purpose
 */
export type AnnotationPurpose = (typeof PurposeValues)[number] | (string & {});