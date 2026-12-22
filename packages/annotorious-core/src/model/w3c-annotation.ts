import type { Annotation, AnnotationBody } from './annotation';
import type { User } from './user';

/**
 * Generic, selector-agnostic shape of a W3C Web Annotation
 */
export interface W3CAnnotation {

  '@context': 'http://www.w3.org/ns/anno.jsonld';

  type: 'Annotation';

  id: string;

  creator?: User;

  created?: string;

  modified?: string;

  body: W3CAnnotationBody | W3CAnnotationBody[];

  target: W3CAnnotationTarget | W3CAnnotationTarget[] | string;

  [key: string]: any;

}

export interface W3CAnnotationBody {

  type?: string;

  id?: string;

  format?: string;

  purpose?: string;

  value?: string;

  source?: string;

  creator?: User;

  created?: string;

  modified?: string;

}

export interface W3CAnnotationTarget {

  id?: string;

  source: string;

  selector?: AbstractW3CSelector;

}

export interface AbstractW3CSelector { }

/**
 * Crosswalks W3C annotation body/bodies to core AnnotationBody objects.
 *
 * Bodies without an ID get a generated `temp-` ID (stripped again by
 * `serializeW3CBodies`). The store indexes bodies globally by ID, so the
 * generated ID must be unique across annotations, and across bodies with
 * identical content in the same annotation. It is therefore derived from
 * the annotation ID and the body's position. Passing the annotation ID keeps
 * generated IDs stable when the same annotation is parsed again; without it,
 * a random UUID stands in for it.
 * */
export const parseW3CBodies = (
  body: W3CAnnotationBody | W3CAnnotationBody[] = [],
  annotationId?: string
): AnnotationBody[] => {
  const prefix = annotationId ?? crypto.randomUUID();

  return (Array.isArray(body) ? body : [body]).map((b, index) => (
    { ...b, id: b.id || `temp-${prefix}-${index}` }
  ));
}

/** Serialization helper to remove core-specific fields from the annotation body. **/
export const serializeW3CBodies = (
  bodies: (AnnotationBody & { annotationId?: string })[]
): W3CAnnotationBody[] =>
  bodies.map(({ annotationId: _, id, ...rest }) =>
    id.startsWith('temp-') ? rest : { ...rest, id });

export const isW3CAnnotation = (annotation: Annotation | W3CAnnotation): annotation is W3CAnnotation =>
  '@context' in annotation && 'body' in annotation;