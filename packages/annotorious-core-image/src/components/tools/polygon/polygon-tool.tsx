import { createMemo, createSignal, createUniqueId, onSettled, Show, untrack } from 'solid-js';
import { boundsFromPoints, boundsToXYWH, computePolygonArea, distance, type Polygon } from '../../../model';
import type { DrawingToolProps } from '../drawing-tool';

export const PolygonTool = (props: DrawingToolProps) => {
  const [points, setPoints] = createSignal<[number, number][]>([]);
  const [cursor, setCursor] = createSignal<[number, number]>();
  const [isClosable, setIsClosable] = createSignal(false);

  let lastPointerDown: { timeStamp: number, x: number, y: number } | undefined;
  let touchPauseTimer: ReturnType<typeof setTimeout> | undefined;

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

  const createPolygon = (vertices: [number, number][]) => {
    const polygon: Polygon = {
      type: 'POLYGON',
      geometry: { points: vertices, bounds: boundsFromPoints(vertices) }
    };

    reset();

    props.onCreate(polygon);
  }

  const onDblClick = () => {
    if (!cursor()) return;

    const vertices = points().slice(0, -1);
    if (vertices.length >= 3 && computePolygonArea(vertices) > 4)
      createPolygon(vertices);
  }

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;

    lastPointerDown = { timeStamp: evt.timeStamp, x: evt.clientX, y: evt.clientY };
    
    if (props.drawingMode === 'drag' && points().length === 0) {
      const point = props.transform.toImageCoordinates(evt);
      setPoints([point]);
      setCursor(point);
    }
  }

  const onPointerMove = (event: Event) => {
    const evt = event as PointerEvent;

    if (touchPauseTimer) clearTimeout(touchPauseTimer);

    const vertices = points();
    if (!vertices.length) return;
    
    const point = props.transform.toImageCoordinates(evt);
    
    setCursor(point);
    setIsClosable(vertices.length > 2 && distance(point, vertices[0]!) * props.viewportScale < 20);
    
    if (evt.pointerType === 'touch')
      touchPauseTimer = setTimeout(onDblClick, 1500);
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;

    if (touchPauseTimer) clearTimeout(touchPauseTimer);

    const current = cursor();

    if (props.drawingMode === 'click') {
      if (!lastPointerDown ||
        evt.timeStamp - lastPointerDown.timeStamp > 300 ||
        distance([lastPointerDown.x, lastPointerDown.y], [evt.clientX, evt.clientY]) >= 5)
        return;
      if (isClosable()) {
        createPolygon([...points()]);
      } else if (!points().length) {
        const point = props.transform.toImageCoordinates(evt);
        setPoints([point]);
        setCursor(point);
      } else if (current) {
        setPoints([...points(), current]);
      }
    } else {
      if (!current) return;

      if (points().length === 1 && (!lastPointerDown ||
        distance([lastPointerDown.x, lastPointerDown.y], [evt.clientX, evt.clientY]) < 5)) {
        reset();
        return;
      }

      evt.stopImmediatePropagation();

      if (isClosable())
        createPolygon([...points()]);
      else
        setPoints([...points(), current]);
    }
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown, true);
    props.addEventListener('pointermove', onPointerMove);
    props.addEventListener('pointerup', onPointerUp, true);
    props.addEventListener('dblclick', onDblClick, true);
  });

  onSettled(() => () => {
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
