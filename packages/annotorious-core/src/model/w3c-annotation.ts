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

// https://stackoverflow.com/questions/6122571/simple-non-secure-hash-function-for-javascript
const hashCode = (obj: object): string => {
  const str = JSON.stringify(obj);

  let hash = 0;

  for (let i = 0, len = str.length; i < len; i++) {
    const chr = str.charCodeAt(i);
    hash = (hash << 5) - hash + chr;
    hash |= 0; // Convert to 32bit integer
  }

  return `${hash}`;
}

/**
 * Crosswalks W3C annotation body/bodies to core AnnotationBody objects
 * */
export const parseW3CBodies = (
  body: W3CAnnotationBody | W3CAnnotationBody[] = []
): AnnotationBody[] =>
  (Array.isArray(body) ? body : [body]).map(b => (
    { ...b, id: b.id || `temp-${hashCode(b)}` }
  ));

/** Serialization helper to remove core-specific fields from the annotation body. **/
export const serializeW3CBodies = (
  bodies: (AnnotationBody & { annotationId?: string })[]
): W3CAnnotationBody[] =>
  bodies.map(({ annotationId: _, id, ...rest }) =>
    id.startsWith('temp-') ? rest : { ...rest, id });

export const isW3CAnnotation = (annotation: Annotation | W3CAnnotation): annotation is W3CAnnotation =>
  '@context' in annotation && 'body' in annotation;