import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ImageAnnotation } from '@annotorious/core-image';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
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
import { useIsomorphicLayoutEffect } from '../hooks/internal/use-latest';
import { useAnnotator } from '../hooks/use-annotator';
import { useSelection, type SelectedAnnotation } from '../hooks/use-selection';
import type { PopupProps } from '../popup-props';
import { createBodyActions } from '../utils/create-body-actions';
import { usePopupAnchor, type PopupAnchor } from './use-popup-anchor';

export interface OpenSeadragonAnnotationPopupProps<E extends { id: string } = ImageAnnotation> {

  /** Show an arrow that points to the annotation **/
  arrow?: boolean;

  /** `padding` is the minimum distance between the arrow and the popup corners **/
  arrowProps?: Omit<FloatingArrowProps, 'context' | 'ref' | 'padding'> & { padding?: number };

  /** @default 'bottom' **/
  placement?: Placement;

  popup: (props: PopupProps<E>) => ReactNode;

}

interface FloatingPopupProps<E extends { id: string }> extends OpenSeadragonAnnotationPopupProps<E> {

  anchor: PopupAnchor;

  anno: OpenSeadragonAnnotator<any, any>;

  event: PointerEvent | KeyboardEvent | undefined;

  selected: SelectedAnnotation<E>;

}

const FloatingPopup = <E extends { id: string }>(props: FloatingPopupProps<E>) => {
  const { anchor, anno, event } = props;

  const { annotation, editable } = props.selected;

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
        boundary: anchor.contextElement,
        padding: { right: 5, left: 5, top: 10, bottom: 10 }
      }),
      arrow({ element: arrowRef, padding: arrowPadding })
    ],
    whileElementsMounted: autoUpdate
  });

  useIsomorphicLayoutEffect(() => {
    refs.setPositionReference(anchor);
  }, [anchor, refs]);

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
        ...createBodyActions(anno, annotation.id)
      })}
    </div>
  );
}

/**
 * Shows a popup next to the selected annotation. Hidden if more than one 
 * annotation is selected. Can be used anywhere inside <Annotorious>.
 * 
 * To build your own popup without Floating UI, see `usePopupAnchor`.
 * 
 * @example <OpenSeadragonAnnotationPopup popup={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const OpenSeadragonAnnotationPopup = <E extends { id: string } = ImageAnnotation>(
  props: OpenSeadragonAnnotationPopupProps<E>
) => {
  const anno = useAnnotator<OpenSeadragonAnnotator<any, any>>();

  const { selected, event } = useSelection<E>();

  const single = selected.length === 1 ? selected[0] : undefined;

  const anchor = usePopupAnchor(single?.annotation.id);

  if (!anno || !anchor || !single) return null;

  // Rendered into the viewer element, so that the popup is visible in fullscreen mode
  return createPortal(
    <FloatingPopup {...props} anchor={anchor} anno={anno} event={event} selected={single} />,
    anchor.contextElement
  );
}
