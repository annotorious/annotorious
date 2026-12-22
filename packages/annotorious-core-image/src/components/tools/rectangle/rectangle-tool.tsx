import { createSignal, Show, createUniqueId, untrack } from 'solid-js';
import type { DrawingToolProps } from '../drawing-tool';
import type { Rectangle } from '../../../model';

export const RectangleTool = (props: DrawingToolProps) => {
  let lastPointerDown: { pointerId: number; timeStamp: number; x: number; y: number } | undefined;

  const [origin, setOrigin] = createSignal<[number, number] | undefined>();
  const [anchor, setAnchor] = createSignal<[number, number] | undefined>();

  const maskId = `rect-mask-${createUniqueId()}`;
  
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

  const bounds = (o = origin(), a = anchor()) => {
    if (!o || !a) return { x: 0, y: 0, w: 0, h: 0 };

    return {
      x: Math.min(a[0], o[0]),
      y: Math.min(a[1], o[1]),
      w: Math.max(1, Math.abs(a[0] - o[0])),
      h: Math.max(1, Math.abs(a[1] - o[1])),
    };
  }

  const buffer = () => 2 / (props.viewportScale ?? 1);

  const startDrawing = (pt: [number, number]) => {
    props.onStart(shape(pt, pt));
    setOrigin(pt);
    setAnchor(pt);
  }

  const resetState = () => {
    setOrigin(undefined);
    setAnchor(undefined);
  }

  const cancelDrawing = () => {
    lastPointerDown = undefined;
    const wasDrawing = Boolean(origin());
    resetState();
    if (wasDrawing) props.onCancel();
  }

  const stopDrawing = (end: [number, number]) => {
    const o = origin();
    const { w, h } = bounds(o, end);

    if (w * h > 15) {
      const final = shape(o, end);
      resetState(); // before onComplete, which may throw or trigger observers
      props.onComplete(final);
    } else {
      cancelDrawing();
    }
  }

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;

    // Drag mode: a second pointer must not restart or hijack a drawing
    if (props.drawingMode === 'drag' && origin()) return;

    lastPointerDown = {
      pointerId: evt.pointerId,
      timeStamp: evt.timeStamp,
      x: evt.clientX,
      y: evt.clientY
    };

    if (props.drawingMode === 'drag')
      startDrawing(props.snap.point(props.transform.toImageCoordinates(evt)));
  }

  const onPointerMove = (event: Event) => {
    const o = origin();
    if (!o) return;

    const evt = event as PointerEvent;
    const point = props.snap.point(props.transform.toImageCoordinates(evt));

    setAnchor(point);
    props.onUpdate(shape(o, point));
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;
    if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;

    const timeDifference = evt.timeStamp - lastPointerDown.timeStamp;
    const moved = Math.hypot(evt.clientX - lastPointerDown.x, evt.clientY - lastPointerDown.y);

    lastPointerDown = undefined;

    const pt = props.snap.point(props.transform.toImageCoordinates(evt));

    if (props.drawingMode === 'click') {
      if (timeDifference > 300 || moved >= 5) return;

      if (origin())
        stopDrawing(pt);
      else
        startDrawing(pt);
    } else if (origin()) {
      if (moved >= 5) {
        evt.stopPropagation();
        stopDrawing(pt);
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
