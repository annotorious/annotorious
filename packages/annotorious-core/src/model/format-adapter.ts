import type { Annotation } from './annotation';

export interface FormatAdapter<A extends Annotation, T> {

  parse(serialized: T): ParseResult<A>;

  parseAll?(serialized: T[]): { parsed: A[], failed: ParseFailure<T>[] };

  serialize(annotation: A): T;

}

export interface ParseFailure<T> { annotation: T; error: Error }

export type ParseResult<A> =
  | { parsed: A; error?: never }
  | { parsed?: never; error: Error };

export const serializeAll = 
  <A extends Annotation, T>(adapter: FormatAdapter<A, T>) =>
    (annotations: A[]) => annotations.map(a => adapter.serialize(a));

export const parseAll =
  <A extends Annotation, T>(adapter: FormatAdapter<A, T>) =>
    (serialized: T[]) => {
      const parsed: A[] = [];
      const failed: ParseFailure<T>[] = [];

      for (const next of serialized) {
        let result: ParseResult<A>;

        try {
          result = adapter.parse(next);
        } catch (error) {
          failed.push({ 
            annotation: next, 
            error: error instanceof Error ? error : new Error(String(error))
          });
          continue;
        }

        if (result.error) failed.push({ annotation: next, error: result.error });
        else if (result.parsed) parsed.push(result.parsed);
      }

      return { parsed, failed };
    };
  