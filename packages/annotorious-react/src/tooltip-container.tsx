import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ImageAnnotation, ImageAnnotator } from '@annotorious/core-image';
import { offset, useFloating } from '@floating-ui/react';
import { useIsomorphicLayoutEffect } from './hooks/internal/use-latest';
import { useAnnotator } from './hooks/use-annotator';
import { useHover } from './hooks/use-hover';
import { useSelection } from './hooks/use-selection';
import type { TooltipProps } from './tooltip-props';

export interface TooltipContainerProps<E = ImageAnnotation> {

  /** Horizontal distance from the pointer, in pixels. @default 10 **/
  offsetX?: number;

  /** Vertical distance from the pointer, in pixels. @default 10 **/
  offsetY?: number;

  tooltip: (props: TooltipProps<E>) => ReactNode;

}

interface InternalTooltipProps<E> extends TooltipContainerProps<E> {

  /** Let the tooltip be wider than the annotator element **/
  naturalWidth?: boolean;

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

  element: HTMLElement;

  naturalWidth: boolean;

}

// By default, browsers don't make the tooltip wider than the annotator element, 
// which would squeeze tooltips on small images
const NATURAL_WIDTH: CSSProperties = { width: 'max-content', maxWidth: 'calc(100vw - 10px)' };

const FloatingTooltip = (props: FloatingTooltipProps) => {
  const { offsetX, offsetY, pointer, element } = props;

  const { refs, floatingStyles } = useFloating({
    placement: 'right-start',
    middleware: [offset({ mainAxis: offsetX, crossAxis: offsetY })]
  });

  useIsomorphicLayoutEffect(() => {
    refs.setPositionReference({
      contextElement: element,
      getBoundingClientRect: () => new DOMRect(pointer.x, pointer.y, 0, 0)
    });
  }, [pointer, refs, element]);

  return (
    <div ref={refs.setFloating} style={{ ...floatingStyles, ...(props.naturalWidth ? NATURAL_WIDTH : {}), pointerEvents: 'none' }}>
      {props.children}
    </div>
  )

}

/** Positions a tooltip. Shared by the annotators for plain images and OpenSeadragon. **/
export const TooltipContainer = <E = ImageAnnotation>(props: InternalTooltipProps<E>) => {
  const { offsetX = 10, offsetY = 10, naturalWidth = false } = props;

  const element = useAnnotator<ImageAnnotator<any, any>>()?.element;

  const hovered = useHover<E>();

  const hasSelection = useSelection().selected.length > 0;

  const [pointer, setPointer] = useState<PointerPosition>();

  useEffect(() => {
    if (!element) return;

    const onPointerMove = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });

    const onPointerLeave = () => setPointer(undefined);

    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerleave', onPointerLeave);

    return () => {
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [element]);

  if (!element || !hovered || !pointer || hasSelection) return null;

  return createPortal(
    <FloatingTooltip
      offsetX={offsetX}
      offsetY={offsetY}
      pointer={pointer}
      element={element}
      naturalWidth={naturalWidth}>
      {props.tooltip({ annotation: hovered })}
    </FloatingTooltip>,
    element
  )
  
}
