import type OpenSeadragon from 'openseadragon';
import type { DrawingMode } from '@annotorious/core-image';
import { onCleanup, type Accessor } from 'solid-js';
import { canvasEventToScreenPoint, clientToScreenPoint } from '../../utils';
import type { ImageRegistry, RegisteredImage } from '../../state';

/** Creates addEventListener implementation for image-core `ToolMount` **/
export const buildToolEventListener = (
  viewer: OpenSeadragon.Viewer,
  image: RegisteredImage,
  registry: ImageRegistry,
  drawingMode: Accessor<DrawingMode | undefined>,
  svg: Accessor<SVGSVGElement | undefined>
) => {
  let rejectedPointer: number | undefined;

  return (type: string, listener: EventListener, capture?: boolean) => {
    const el = svg();
    if (!el) return;

    const handled = new WeakSet<Event>();

    const isRejectedRelease = (event: Event) => {
      if (type !== 'pointerup' || rejectedPointer === undefined ||
        rejectedPointer !== (event as PointerEvent).pointerId)
        return false;

      rejectedPointer = undefined;
      return true;
    }

    const onEvent: EventListener = event => {
      handled.add(event);

      if (type === 'pointerdown') {
        const pointer = event as PointerEvent;

        const hit = registry.getImageAt(clientToScreenPoint(viewer, pointer));
        if (!hit || hit.tiledImage !== image.tiledImage) {
          rejectedPointer = pointer.pointerId;
          return;
        }

        rejectedPointer = undefined;
        
        // Keep a drag on its starting image, including when it leaves the SVG.
        if (drawingMode() === 'drag' && pointer.isPrimary && pointer.button === 0)
          el.setPointerCapture(pointer.pointerId);
      } else if (isRejectedRelease(event)) {
        return;
      }

      listener(event);
    }

    el.addEventListener(type, onEvent, capture);
    onCleanup(() => el.removeEventListener(type, onEvent, capture));

    const osdEvent = type === 'pointerup' ? 'canvas-click'
      : type === 'pointermove' ? 'canvas-drag'
      : type === 'dblclick' ? 'canvas-double-click'
      : undefined;

    if (!osdEvent) return;

    const forward = (event: OpenSeadragon.CanvasEvent) => {
      if (isRejectedRelease(event.originalEvent)) return;
      const hit = registry.getImageAt(canvasEventToScreenPoint(viewer, event));
      if (!handled.has(event.originalEvent) && hit && hit.tiledImage === image.tiledImage)
        listener(event.originalEvent);
    }

    viewer.addHandler(osdEvent, forward);

    onCleanup(() => viewer.removeHandler(osdEvent, forward));
  };
}
