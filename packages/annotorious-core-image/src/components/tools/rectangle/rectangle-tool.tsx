import { createSignal, Show, createUniqueId, untrack } from 'solid-js';
import type { DrawingToolProps } from '../drawing-tool';
import type { Rectangle } from '../../../model';

export const RectangleTool = (props: DrawingToolProps) => {
  let lastPointerDown: { pointerId: number; time: number; x: number; y: number } | undefined;

  const [origin, setOrigin] = createSignal<[number, number] | undefined>();
  const [anchor, setAnchor] = createSignal<[number, number] | undefined>();

  const bounds = (o = origin(), a = anchor()) => {
    if (!o || !a) return { x: 0, y: 0, w: 0, h: 0 };

    return {
      x: Math.min(a[0], o[0]),
      y: Math.min(a[1], o[1]),
      w: Math.max(1, Math.abs(a[0] - o[0])),
      h: Math.max(1, Math.abs(a[1] - o[1])),
    };
  }

  const maskId = `rect-mask-${createUniqueId()}`;
  
  const buffer = () => 2 / (props.viewportScale ?? 1);

  const shape = (o = origin(), a = anchor()): Rectangle => {
    const { x, y, w, h } = bounds(o, a);
    return {
      type: 'RECTANGLE',
      geometry: {
        bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h },
        rot: 0, x, y, w, h
      }
    };
  }

  const startDrawing = (pt: [number, number]) => {
    setOrigin(pt);
    setAnchor(pt);
    props.onStart?.(shape(pt, pt));
  }

  const cancelDrawing = () => {
    lastPointerDown = undefined;
    if (origin()) props.onCancel?.();
    setOrigin(undefined);
    setAnchor(undefined);
  }

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;
    lastPointerDown = { pointerId: evt.pointerId, time: performance.now(), x: evt.clientX, y: evt.clientY };

    if (props.drawingMode === 'drag') {
      const pt = props.transform.toImageCoordinates(evt);
      startDrawing(pt);
    }
  }

  const onPointerMove = (event: Event) => {
    const o = origin();
    if (!o) return;
    const evt = event as PointerEvent;
    const point = props.transform.toImageCoordinates(evt);
    setAnchor(point);
    props.onUpdate?.(shape(o, point));
  }

  const stopDrawing = () => {
    const { w, h } = bounds();

    if (w * h > 15) {
      props.onCreate(shape());
      setOrigin(undefined);
      setAnchor(undefined);
    } else {
      cancelDrawing();
    }
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;
    if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;

    const timeDifference = performance.now() - lastPointerDown.time;
    const moved = Math.hypot(evt.clientX - lastPointerDown.x, evt.clientY - lastPointerDown.y);
    
    lastPointerDown = undefined;

    if (props.drawingMode === 'click') {
      if (timeDifference > 300 || moved >= 5) return;

      if (origin()) {
        stopDrawing();
      } else {
        const pt = props.transform.toImageCoordinates(evt);
        startDrawing(pt);
      }
    } else if (origin()) {
      if (moved >= 5) {
        evt.stopPropagation();
        stopDrawing();
      } else {
        cancelDrawing();
      }
    }
  }

  const onPointerCancel = (event: Event) => {
    const evt = event as PointerEvent;
    if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;
    lastPointerDown = undefined;
    if (props.drawingMode === 'drag') cancelDrawing();
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown);
    props.addEventListener('pointermove', onPointerMove);
    props.addEventListener('pointerup', onPointerUp, true);
    props.addEventListener('pointercancel', onPointerCancel, true);
  });

  return (
    <g class="a9s-annotation a9s-rubberband">
      <Show when={origin()}>
        <defs>
          <mask id={maskId} class="a9s-rubberband-rectangle-mask">
            <rect
              class="rect-mask-bg"
              x={bounds().x - buffer()}
              y={bounds().y - buffer()}
              width={bounds().w + 2 * buffer()}
              height={bounds().h + 2 * buffer()} />

            <rect
              class="rect-mask-fg"
              x={bounds().x}
              y={bounds().y}
              width={bounds().w}
              height={bounds().h} />
          </mask>
        </defs>

        <rect
          class="a9s-outer"
          mask={`url(#${maskId})`}
          x={bounds().x}
          y={bounds().y}
          width={bounds().w}
          height={bounds().h} />

        <rect
          class="a9s-inner"
          x={bounds().x}
          y={bounds().y}
          width={bounds().w}
          height={bounds().h} />
      </Show>
    </g>
  )

}
