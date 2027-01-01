import type { ImageAnnotation } from '@annotorious/core-image';
import { TooltipContainer, type TooltipContainerProps } from '../tooltip-container';

export type ImageTooltipProps<E = ImageAnnotation> = TooltipContainerProps<E>;

/**
 * Shows a tooltip that follows the pointer while it is over an annotation. 
 * Hidden while there is a selection. Can be used anywhere inside <Annotorious>.
 * 
 * @example <ImageTooltip tooltip={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const ImageTooltip = <E = ImageAnnotation>(props: ImageTooltipProps<E>) => (
  <TooltipContainer {...props} naturalWidth />
);
