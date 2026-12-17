import { createSignal, Show, createUniqueId, untrack } from 'solid-js';
import type { DrawingToolProps } from '../drawing-tool';
import type { Rectangle } from '../../../model';

export const RectangleTool = (props: DrawingToolProps) => {
  let lastPointerDown: { time: number; x: number; y: number } | undefined;

  const [origin, setOrigin] = createSignal<[number, number] | undefined>();
  const [anchor, setAnchor] = createSignal<[number, number] | undefined>();

  const bounds = () => {
    const o = origin();
    const a = anchor();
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

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;
    lastPointerDown = { time: performance.now(), x: evt.clientX, y: evt.clientY };

    if (props.drawingMode === 'drag') {
      const pt = props.transform.toImageCoordinates(evt);
      setOrigin(pt);
      setAnchor(pt);
    }
  }

  const onPointerMove = (event: Event) => {
    if (!origin()) return;
    const evt = event as PointerEvent;
    setAnchor(props.transform.toImageCoordinates(evt));
  }

  const stopDrawing = () => {
    const { x, y, w, h } = bounds();

    if (w * h > 15) {
      const shape: Rectangle = {
        type: 'RECTANGLE',
        geometry: {
          bounds: {
            minX: x,
            minY: y,
            maxX: x + w,
            maxY: y + h
          },
          rot: 0,
          x,
          y,
          w,
          h
        }
      };

      props.onCreate(shape);
    }

    setOrigin(undefined);
    setAnchor(undefined);
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;
    if (!lastPointerDown) return;

    const timeDifference = performance.now() - lastPointerDown.time;
    const moved = Math.hypot(evt.clientX - lastPointerDown.x, evt.clientY - lastPointerDown.y);
    
    lastPointerDown = undefined;

    if (props.drawingMode === 'click') {
      if (timeDifference > 300 || moved >= 5) return;

      if (origin()) {
        stopDrawing();
      } else {
        const pt = props.transform.toImageCoordinates(evt);
        setOrigin(pt);
        setAnchor(pt);
      }
    } else if (origin()) {
      if (moved >= 5) {
        evt.stopPropagation();
        stopDrawing();
      } else {
        setOrigin(undefined);
        setAnchor(undefined);
      }
    }
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown);
    props.addEventListener('pointermove', onPointerMove);
    props.addEventListener('pointerup', onPointerUp, true);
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
