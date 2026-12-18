import { createMemo, createSignal, createUniqueId, onCleanup, Show, untrack } from 'solid-js';
import { boundsFromPoints, boundsToXYWH, computePolygonArea, distance, type Polygon } from '../../../model';
import type { DrawingToolProps } from '../drawing-tool';

export const PolygonTool = (props: DrawingToolProps) => {
  const [points, setPoints] = createSignal<[number, number][]>([]);
  const [cursor, setCursor] = createSignal<[number, number]>();
  const [isClosable, setIsClosable] = createSignal(false);

  let lastPointerDown: { pointerId: number, timeStamp: number, x: number, y: number } | undefined;
  let touchPauseTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingMouseStart: [number, number] | undefined;
  let recentlyCompleted = false;
  let ignorePointerUp = false;

  const maskId = `polygon-mask-${createUniqueId()}`;
  
  const coords = createMemo(() => {
    const current = cursor();
    return current ? (isClosable() ? points() : [...points(), current]) : [];
  });
  
  const mask = createMemo(() => coords().length
    ? boundsToXYWH(boundsFromPoints(coords()), 2 / props.viewportScale)
    : undefined);
  
  const pointString = createMemo(() => coords().map(point => point.join(',')).join(' '));

  const reset = () => {
    setPoints([]);
    setCursor(undefined);
    setIsClosable(false);
  }

  const polygon = (vertices: [number, number][]): Polygon => ({
    type: 'POLYGON',
    geometry: { points: vertices, bounds: boundsFromPoints(vertices) }
  });

  const createPolygon = (vertices: [number, number][]) => {
    reset();
    recentlyCompleted = true;
    props.onCreate(polygon(vertices));
  }

  const onDblClick = () => {
    if (!cursor()) return;

    const vertices = points().slice(0, -1);
    if (vertices.length >= 3 && computePolygonArea(vertices) > 4)
      createPolygon(vertices);
  }

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;

    lastPointerDown = { pointerId: evt.pointerId, timeStamp: evt.timeStamp, x: evt.clientX, y: evt.clientY };
    
    if (props.drawingMode === 'drag' && points().length === 0) {
      const point = props.transform.toImageCoordinates(evt);
      setPoints([point]);
      setCursor(point);
      // Mouse and pen click counts arrive on mousedown, not pointerdown.
      if (evt.pointerType === 'mouse' || evt.pointerType === 'pen')
        pendingMouseStart = point;
      else
        props.onStart?.(polygon([point]));
    }
  }

  const onMouseDown = (event: Event) => {
    if (!lastPointerDown) return;
    const evt = event as MouseEvent;
    ignorePointerUp = recentlyCompleted && evt.detail > 1;
    recentlyCompleted = false;
    if (ignorePointerUp) {
      pendingMouseStart = undefined;
      reset();
    } else if (pendingMouseStart) {
      props.onStart?.(polygon([pendingMouseStart]));
      pendingMouseStart = undefined;
    }
  }

  const onPointerMove = (event: Event) => {
    const evt = event as PointerEvent;

    if (touchPauseTimer) clearTimeout(touchPauseTimer);

    const vertices = points();
    if (!vertices.length) return;
    if (pendingMouseStart) {
      props.onStart?.(polygon([pendingMouseStart]));
      pendingMouseStart = undefined;
    }
    
    const point = props.transform.toImageCoordinates(evt);
    const closable = vertices.length > 2 && distance(point, vertices[0]!) * props.viewportScale < 20;
    
    setCursor(point);
    setIsClosable(closable);
    props.onUpdate?.(polygon(closable ? vertices : [...vertices, point]));
    
    if (evt.pointerType === 'touch')
      touchPauseTimer = setTimeout(onDblClick, 1500);
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;

    if (touchPauseTimer) clearTimeout(touchPauseTimer);

    if (ignorePointerUp) {
      ignorePointerUp = false;
      lastPointerDown = undefined;
      return;
    }

    if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;
    const down = lastPointerDown;
    lastPointerDown = undefined;
    const current = cursor();

    if (props.drawingMode === 'click') {
      if (evt.timeStamp - down.timeStamp > 300 ||
        distance([down.x, down.y], [evt.clientX, evt.clientY]) >= 5)
        return;
      if (isClosable()) {
        createPolygon([...points()]);
      } else if (!points().length) {
        const point = props.transform.toImageCoordinates(evt);
        setPoints([point]);
        setCursor(point);
        props.onStart?.(polygon([point]));
      } else if (current) {
        const vertices = [...points(), current];
        setPoints(vertices);
        props.onUpdate?.(polygon([...vertices, current]));
      }
    } else {
      if (!current) return;

      if (points().length === 1 &&
        distance([down.x, down.y], [evt.clientX, evt.clientY]) < 5) {
        if (!pendingMouseStart) props.onCancel?.();
        pendingMouseStart = undefined;
        reset();
        return;
      }

      if (pendingMouseStart) {
        props.onStart?.(polygon([pendingMouseStart]));
        pendingMouseStart = undefined;
      }

      evt.stopImmediatePropagation();

      if (isClosable())
        createPolygon([...points()]);
      else {
        const vertices = [...points(), current];
        setPoints(vertices);
        props.onUpdate?.(polygon([...vertices, current]));
      }
    }
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown, true);
    props.addEventListener('mousedown', onMouseDown, true);
    props.addEventListener('pointermove', onPointerMove);
    props.addEventListener('pointerup', onPointerUp, true);
    props.addEventListener('pointercancel', event => {
      const evt = event as PointerEvent;
      if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;
      if (touchPauseTimer) clearTimeout(touchPauseTimer);
      lastPointerDown = undefined;
      if (props.drawingMode === 'drag' && points().length === 1) {
        if (!pendingMouseStart) props.onCancel?.();
        pendingMouseStart = undefined;
        reset();
      }
    }, true);
    props.addEventListener('dblclick', onDblClick, true);
  });

  onCleanup(() => {
    if (touchPauseTimer) clearTimeout(touchPauseTimer);
  });

  return (
    <g class="a9s-annotation a9s-rubberband">
      <Show when={mask()}>
        {bounds => (
          <>
            <defs>
              <mask id={maskId} class="a9s-rubberband-polygon-mask">
                <rect x={bounds().x} y={bounds().y} width={bounds().w} height={bounds().h} />
                <polygon points={pointString()} />
              </mask>
            </defs>

            <polygon 
              class="a9s-outer" 
              mask={`url(#${maskId})`} 
              points={pointString()} />

            <polygon 
              class="a9s-inner" 
              points={pointString()} />

            <Show when={isClosable() && points()[0]}>
              {first => <circle class="a9s-polygon-close-handle" cx={first()[0]} cy={first()[1]} r={4 / props.viewportScale} />}
            </Show>
          </>
        )}
      </Show>
    </g>
  )
  
}
