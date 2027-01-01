import type { ImageAnnotation } from '@annotorious/core-image';
import { PopupContainer, type PopupContainerProps } from '../popup-container';

export type ImagePopupProps<E extends { id: string } = ImageAnnotation> = PopupContainerProps<E>;

/**
 * Shows a popup next to the selected annotation. Hidden if more than one 
 * annotation is selected. Can be used anywhere inside <Annotorious>.
 * 
 * @example <ImagePopup popup={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const ImagePopup = <E extends { id: string } = ImageAnnotation>(
  props: ImagePopupProps<E>
) => (
  <PopupContainer {...props} />
);
