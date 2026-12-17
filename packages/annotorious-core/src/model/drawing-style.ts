import type { Annotation } from './annotation';
import type { AnnotationState } from './annotation-state';

type RGB = `rgb(${number}, ${number}, ${number})`;

type RGBA = `rgba(${number}, ${number}, ${number}, ${number})`;

type HEX = `#${string}`;

export type Color = RGB | RGBA | HEX;

export interface DrawingStyle<C = Color> {

  fill?: C;

  fillOpacity?: number;

  stroke?: C;

  strokeOpacity?: number;

  strokeWidth?: number;

}

export type DrawingStyleExpression<
  T extends Annotation = Annotation,
  D extends DrawingStyle<unknown> = DrawingStyle,
  C = undefined
> = D | ((annotation: T, state: AnnotationState<C>) => D | undefined);

export const evalStyle = <
  T extends Annotation = Annotation,
  D extends DrawingStyle<unknown> = DrawingStyle,
  C = undefined
>(
  annotation: T,
  style: DrawingStyleExpression<T, D, C>,
  state: AnnotationState<C>
): D | undefined => {
  return typeof style === 'function' ? style(annotation, state) : style;
};

export const chainStyles = <
  T extends Annotation = Annotation,
  D extends DrawingStyle<unknown> = DrawingStyle,
  S = undefined
>(
  applyFirst: DrawingStyleExpression<T, D, S>,
  applySecond: DrawingStyleExpression<T, D, S>
): DrawingStyleExpression<T, D, S> => {
  if (typeof applyFirst !== 'function' && typeof applySecond !== 'function') {
    // Simple case: just two objects
    return {
      ...applyFirst,
      ...applySecond
    };
  } else {
    // Return a function
    return (a: T, state: AnnotationState<S>) => {
      const first = typeof applyFirst === 'function' ? applyFirst(a, state) : applyFirst;
      const second = typeof applySecond === 'function' ? applySecond(a, state) : applySecond;

      return {
        ...first,
        ...second
      } as D
    }
  }
}
