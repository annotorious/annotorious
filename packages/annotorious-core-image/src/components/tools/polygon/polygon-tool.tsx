import { createMemo, createSignal, createUniqueId, flush, onCleanup, Show, untrack } from 'solid-js';
import { boundsFromPoints, boundsToXYWH, computePolygonArea, distance, type Polygon } from '../../../model';
import type { DrawingToolProps } from '../drawing-tool';

type Vertex = [number, number];

/** Max. distance to an existing vertex, in screen pixels, for snapping to it **/
const SNAP_DISTANCE = 20;

/** Touch: time (ms) the user needs to keep the finger in place to finish the polygon **/
const TOUCH_PAUSE_LIMIT = 1500;

export const PolygonTool = (props: DrawingToolProps) => {
  const [points, setPoints] = createSignal<Vertex[]>([]);
  const [cursor, setCursor] = createSignal<Vertex>();
  const [isClosable, setIsClosable] = createSignal(false);

  let lastPointerDown: { pointerId: number, timeStamp: number, x: number, y: number } | undefined;
  let touchPauseTimer: ReturnType<typeof setTimeout> | undefined;

  // Mouse and pen: the start is deferred until we know it isn't a double click
  let pendingMouseStart: Vertex | undefined;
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

  const clearTouchTimer = () => {
    if (touchPauseTimer) clearTimeout(touchPauseTimer);
    touchPauseTimer = undefined;
  }

  const polygon = (vertices: Vertex[]): Polygon => ({
    type: 'POLYGON',
    geometry: { points: vertices, bounds: boundsFromPoints(vertices) }
  });

  /** Starts the draft first; local state is only committed once the store accepted it. */
  const startDrawing = (point: Vertex) => {
    props.onStart(polygon([point]));
    setPoints([point]);
    setCursor(point);
  }

  /** Fires the deferred mouse/pen start. Resets the tool if the store refuses it. */
  const flushPendingStart = () => {
    if (!pendingMouseStart) return;

    const start = pendingMouseStart;
    pendingMouseStart = undefined;

    try {
      props.onStart(polygon([start]));
    } catch (error) {
      reset();
      throw error;
    }
  }

  /** Abandons the current drawing. Only emits a cancel if a draft was actually started. */
  const cancelDrawing = () => {
    clearTouchTimer();

    const hadDraft = points().length > 0 && !pendingMouseStart;
    pendingMouseStart = undefined;
    reset();

    if (hadDraft) props.onCancel();
  }

  /** Returns false (and leaves the polygon open) if the shape is too small. */
  const createPolygon = (vertices: Vertex[]): boolean => {
    if (vertices.length < 3 || computePolygonArea(vertices) <= 4)
      return false;

    clearTouchTimer();
    reset(); // before onComplete, which may throw or trigger observers
    recentlyCompleted = true;
    props.onComplete(polygon(vertices));
    return true;
  }

  const onDblClick = () => {
    // OpenSeadragon reports the second click and the double click in the same
    // task. Without flushing, the vertex added by the click isn't there yet.
    flush();

    if (!cursor()) return;

    // The second click of the double click added a duplicate final vertex
    createPolygon(points().slice(0, -1));
  }

  /** Is the given point on top of the vertex, as seen on the screen? **/
  const isNear = (point: Vertex, vertex: Vertex) =>
    distance(point, vertex) * props.viewportScale < SNAP_DISTANCE;

  const onTouchPause = () => {
    const current = cursor();
    const last = points().at(-1);
    if (!current || !last) return;

    // Unlike after a double click, the current position isn't a vertex yet
    createPolygon(isClosable() || isNear(current, last) ? [...points()] : [...points(), current]);
  }

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;
    if (evt.button !== 0 || !evt.isPrimary) return;

    lastPointerDown = { pointerId: evt.pointerId, timeStamp: evt.timeStamp, x: evt.clientX, y: evt.clientY };

    if (props.drawingMode === 'drag' && points().length === 0) {
      const point = props.transform.toImageCoordinates(evt);

      // Mouse and pen click counts arrive on mousedown, not pointerdown.
      if (evt.pointerType === 'mouse' || evt.pointerType === 'pen') {
        setPoints([point]);
        setCursor(point);
        pendingMouseStart = point;
      } else {
        startDrawing(point);
      }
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
    } else {
      flushPendingStart();
    }
  }

  const onPointerMove = (event: Event) => {
    const evt = event as PointerEvent;

    clearTouchTimer();

    const vertices = points();
    if (!vertices.length) return;

    flushPendingStart();

    const point = props.transform.toImageCoordinates(evt);
    const closable = vertices.length > 2 && isNear(point, vertices[0]!);

    setCursor(point);
    setIsClosable(closable);
    props.onUpdate(polygon(closable ? vertices : [...vertices, point]));

    if (evt.pointerType === 'touch')
      touchPauseTimer = setTimeout(onTouchPause, TOUCH_PAUSE_LIMIT);
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;

    clearTouchTimer();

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
        startDrawing(props.transform.toImageCoordinates(evt));
      } else if (current) {
        const vertices = [...points(), current];
        setPoints(vertices);
        props.onUpdate(polygon([...vertices, current]));
      }
    } else {
      if (!current) return;

      const moved = distance([down.x, down.y], [evt.clientX, evt.clientY]);

      // A plain click right after the first point: not a drag, drop the drawing
      if (points().length === 1 && moved < 5) {
        cancelDrawing();
        return;
      }

      flushPendingStart();

      evt.stopImmediatePropagation();

      if (isClosable()) {
        createPolygon([...points()]);
      } else {
        const vertices = [...points(), current];
        setPoints(vertices);
        props.onUpdate(polygon([...vertices, current]));
      }
    }
  }

  const onPointerCancel = (event: Event) => {
    const evt = event as PointerEvent;
    if (!lastPointerDown || lastPointerDown.pointerId !== evt.pointerId) return;

    lastPointerDown = undefined;

    if (props.drawingMode === 'drag' && points().length === 1)
      cancelDrawing();
    else
      clearTouchTimer();
  }

  const onKeyDown = (event: Event) => {
    if ((event as KeyboardEvent).key !== 'Escape' || !points().length) return;
    cancelDrawing();
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown, true);
    props.addEventListener('mousedown', onMouseDown, true);
    props.addEventListener('pointermove', onPointerMove);
    props.addEventListener('pointerup', onPointerUp, true);
    props.addEventListener('pointercancel', onPointerCancel, true);
    props.addEventListener('dblclick', onDblClick, true);
    props.addEventListener('keydown', onKeyDown);
  });

  onCleanup(clearTouchTimer);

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