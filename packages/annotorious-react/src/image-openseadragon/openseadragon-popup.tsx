import type { ImageAnnotation } from '@annotorious/core-image';
import { PopupContainer, type PopupContainerProps } from '../popup-container';

export type OpenSeadragonPopupProps<E extends { id: string } = ImageAnnotation> = PopupContainerProps<E>;

/**
 * Shows a popup next to the selected annotation. Hidden if more than one 
 * annotation is selected. Can be used anywhere inside <Annotorious>.
 * 
 * @example <OpenSeadragonPopup popup={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const OpenSeadragonPopup = <E extends { id: string } = ImageAnnotation>(
  props: OpenSeadragonPopupProps<E>
) => (
  <PopupContainer {...props} keepInside />
);
