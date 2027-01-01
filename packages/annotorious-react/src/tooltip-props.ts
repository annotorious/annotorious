import type { Annotation } from '@annotorious/core';

/** Props that your own tooltip component receives **/
export interface TooltipProps<E = Annotation> {

  annotation: E;

}
