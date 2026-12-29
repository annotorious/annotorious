import { useCallback, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ImageAnnotation } from '@annotorious/core-image';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { useIsomorphicLayoutEffect } from '../hooks/internal/use-latest';
import { useAnnotator } from '../hooks/use-annotator';
import { useBodyActions } from '../hooks/use-body-actions';
import { useSelection, type SelectedAnnotation } from '../hooks/use-selection';
import type { PopupProps } from '../popup-props';
import { useAnnotationClientBounds } from './use-annotation-client-bounds';
import {
  arrow,
  autoUpdate,
  flip,
  FloatingArrow,
  offset,
  shift,
  useFloating,
  type FloatingArrowProps,
  type Placement
} from '@floating-ui/react';

export interface OpenSeadragonAnnotationPopupProps<E extends { id: string } = ImageAnnotation> {

  arrow?: boolean;

  /** `padding` is the minimum distance between the arrow and the popup corners **/
  arrowProps?: Omit<FloatingArrowProps, 'context' | 'ref' | 'padding'> & { padding?: number };

  /** @default 'bottom' **/
  placement?: Placement;

  popup: (props: PopupProps<E>) => ReactNode;

}

interface FloatingPopupProps<E extends { id: string }> extends OpenSeadragonAnnotationPopupProps<E> {

  anno: OpenSeadragonAnnotator<any, any>;

  bounds: DOMRect;

  event: PointerEvent | KeyboardEvent | undefined;

  selected: SelectedAnnotation<E>;

}

const FloatingPopup = <E extends { id: string }>(props: FloatingPopupProps<E>) => {
  const { anno, bounds, event } = props;

  const { element } = anno;

  const { annotation, editable } = props.selected;

  const { addBody, deleteBody, updateBody } = useBodyActions(annotation.id);

  const onUpdateBody = useCallback<PopupProps['onUpdateBody']>(
    (current, next) => updateBody(current.id, next), 
    [updateBody]
  );

  const { padding: arrowPadding = 5, ...arrowProps } = props.arrowProps ?? {};

  const arrowRef = useRef<SVGSVGElement>(null);

  const { refs, floatingStyles, context } = useFloating({
    open: true,
    placement: props.placement ?? 'bottom',
    middleware: [
      offset(10),
      flip({ crossAxis: true }),
      shift({
        crossAxis: true,
        boundary: element,
        padding: { right: 5, left: 5, top: 10, bottom: 10 }
      }),
      arrow({ element: arrowRef, padding: arrowPadding })
    ],
    whileElementsMounted: autoUpdate
  });

  useIsomorphicLayoutEffect(() => {
    // Track the position relative to the viewer element, so that the popup
    // stays in place if the viewer moves because of a change in page layout
    const { left, top } = element.getBoundingClientRect();
    const offsetX = bounds.x - left;
    const offsetY = bounds.y - top;

    refs.setPositionReference({
      contextElement: element,
      getBoundingClientRect: () => {
        const { left, top } = element.getBoundingClientRect();
        return new DOMRect(left + offsetX, top + offsetY, bounds.width, bounds.height);
      }
    });
  }, [bounds, element, refs]);

  return (
    <div
      ref={refs.setFloating}
      className="a9s-popup a9s-image-popup"
      style={floatingStyles}>
      {props.arrow && (
        <FloatingArrow {...arrowProps} ref={arrowRef} context={context} />
      )}

      {props.popup({
        annotation,
        ...(editable === undefined ? {} : { editable }),
        ...(event === undefined ? {} : { event }),
        onCreateBody: addBody,
        onDeleteBody: deleteBody,
        onUpdateBody
      })}
    </div>
  );
}

/**
 * Shows a popup next to the selected annotation. Hidden if more than one 
 * annotation is selected. Can be used anywhere inside <Annotorious>.
 * 
 * @example <OpenSeadragonAnnotationPopup popup={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const OpenSeadragonAnnotationPopup = <E extends { id: string } = ImageAnnotation>(
  props: OpenSeadragonAnnotationPopupProps<E>
) => {
  const anno = useAnnotator<OpenSeadragonAnnotator<any, any>>();

  const { selected, event } = useSelection<E>();

  const single = selected.length === 1 ? selected[0] : undefined;

  const bounds = useAnnotationClientBounds(single?.annotation.id);

  if (!anno || !bounds || !single) return null;

  // Rendered into the viewer element, so that the popup is visible in fullscreen mode
  return createPortal(
    <FloatingPopup {...props} anno={anno} bounds={bounds} event={event} selected={single} />,
    anno.element
  )
  
}
