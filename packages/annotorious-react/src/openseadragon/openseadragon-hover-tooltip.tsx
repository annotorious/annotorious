import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ImageAnnotation } from '@annotorious/core-image';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { offset, useFloating } from '@floating-ui/react';
import { useIsomorphicLayoutEffect } from '../hooks/internal/use-latest';
import { useAnnotator } from '../hooks/use-annotator';
import { useHover } from '../hooks/use-hover';
import { useSelection } from '../hooks/use-selection';

export interface HoverTooltipContentProps<E = ImageAnnotation> {

  annotation: E;

}

export interface OpenSeadragonHoverTooltipProps<E = ImageAnnotation> {

  /** Horizontal distance from the pointer, in pixels. @default 10 **/
  offsetX?: number;

  /** Vertical distance from the pointer, in pixels. @default 10 **/
  offsetY?: number;

  tooltip: (props: HoverTooltipContentProps<E>) => ReactNode;

}

interface PointerPosition { 
  
  x: number;
  
  y: number;

}

interface FloatingTooltipProps {

  children: ReactNode;

  offsetX: number;

  offsetY: number;

  pointer: PointerPosition;

  viewerElement: HTMLElement;

}

const FloatingTooltip = (props: FloatingTooltipProps) => {
  const { offsetX, offsetY, pointer, viewerElement } = props;

  const { refs, floatingStyles } = useFloating({
    placement: 'right-start',
    middleware: [offset({ mainAxis: offsetX, crossAxis: offsetY })]
  });

  useIsomorphicLayoutEffect(() => {
    refs.setPositionReference({
      contextElement: viewerElement,
      getBoundingClientRect: () => new DOMRect(pointer.x, pointer.y, 0, 0)
    });
  }, [pointer, refs, viewerElement]);

  return (
    <div ref={refs.setFloating} style={{ ...floatingStyles, pointerEvents: 'none' }}>
      {props.children}
    </div>
  )

}

/**
 * Shows a tooltip that follows the pointer while it is over an annotation. 
 * Hidden while there is a selection. Can be used anywhere inside <Annotorious>.
 * 
 * @example <OpenSeadragonHoverTooltip tooltip={({ annotation }) => <div>{annotation.id}</div>} />
 */
export const OpenSeadragonHoverTooltip = <E = ImageAnnotation>(props: OpenSeadragonHoverTooltipProps<E>) => {
  const { offsetX = 10, offsetY = 10 } = props;

  const viewerElement = useAnnotator<OpenSeadragonAnnotator<any, any>>()?.element;

  const hovered = useHover<E>();

  const hasSelection = useSelection().selected.length > 0;

  const [pointer, setPointer] = useState<PointerPosition>();

  useEffect(() => {
    if (!viewerElement) return;

    const onPointerMove = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });

    const onPointerLeave = () => setPointer(undefined);

    viewerElement.addEventListener('pointermove', onPointerMove);
    viewerElement.addEventListener('pointerleave', onPointerLeave);

    return () => {
      viewerElement.removeEventListener('pointermove', onPointerMove);
      viewerElement.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [viewerElement]);

  if (!viewerElement || !hovered || !pointer || hasSelection) return null;

  return createPortal(
    <FloatingTooltip
      offsetX={offsetX}
      offsetY={offsetY}
      pointer={pointer}
      viewerElement={viewerElement}>
      {props.tooltip({ annotation: hovered })}
    </FloatingTooltip>,
    viewerElement
  )
  
}
