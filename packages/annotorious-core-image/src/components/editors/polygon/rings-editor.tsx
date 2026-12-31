import { createMemo, createSignal, createUniqueId, For, onSettled, Show, type Accessor } from 'solid-js';
import { 
  boundsFromPoints, 
  boundsToXYWH, 
  multipolygonElementToPath, 
  type MultiPolygonElement, 
  type Shape 
} from '../../../model';
import { isTouch } from '../../utils';
import { Editor, type Grab } from '../editor';
import type { EditorImplementationProps } from '../editor-mount';
import { Handle } from '../handle';
import { MidpointHandle } from '../handle-midpoint';

type Vertex = [number, number];

interface Midpoint {

  point: Vertex;

  /** Position of the ring this midpoint is on, and of the corner before it **/
  elementIdx: number;

  ringIdx: number;

  cornerIdx: number;

}

interface RingsEditorProps extends EditorImplementationProps {

  fillRule: 'evenodd' | 'nonzero';

  /** Reads the shape as a list of multipolygon elements **/
  getElements(shape: Shape): MultiPolygonElement[];

  /** Returns a copy of the shape with the updated elements **/
  setElements(shape: Shape, elements: MultiPolygonElement[]): Shape;

}

/** Max. time (ms) between pointer down and up to count as a click **/
const CLICK_THRESHOLD = 250;

/** Max. distance to a corner or midpoint, in screen pixels, for midpoints to show **/
const MIDPOINT_HOVER_DISTANCE = 1000;

/** Min. distance between corner and midpoint, in screen pixels, for midpoints to show **/
const MIN_MIDPOINT_DISTANCE = 12;

/** Radius of the midpoint cutout in the shape mask, in screen pixels **/
const MIDPOINT_MASK_RADIUS = 4.5;

const MIN_CORNERS = 3;

const cornerHandle = (elementIdx: number, ringIdx: number, cornerIdx: number) =>
  `HANDLE-${elementIdx}-${ringIdx}-${cornerIdx}`;

/** Updates the points of each ring, and the element bounds **/
const mapRings = (
  elements: MultiPolygonElement[], 
  fn: (points: Vertex[], elementIdx: number, ringIdx: number) => Vertex[]
): MultiPolygonElement[] => elements.map((element, elementIdx) => {
  const rings = element.rings.map((ring, ringIdx) => 
    ({ ...ring, points: fn(ring.points, elementIdx, ringIdx) }));

  const [exterior] = rings;
  const bounds = exterior ? boundsFromPoints(exterior.points) : element.bounds;

  return { ...element, rings, bounds };
});

/**
 * Shared implementation for all editors that work on closed rings
 * of corner points, i.e. the Polygon and MultiPolygon editors.
 */
export const RingsEditor = (props: RingsEditorProps) => {
  let container!: SVGGElement;
  let svg: SVGSVGElement;
  let lastHandleClick: number | undefined;

  // Selected corners, identified by handle name
  const [selectedCorners, setSelectedCorners] = createSignal<string[]>([]);
  const [visibleMidpoint, setVisibleMidpoint] = createSignal<number>();
  const [isHandleHovered, setIsHandleHovered] = createSignal(false);

  const maskId = `polygon-mask-${createUniqueId()}`;

  const shape = () => props.annotation.target.selector;

  const elements = createMemo(() => props.getElements(shape()));

  const paths = createMemo(() => elements().map(multipolygonElementToPath));

  const maskRadius = () => MIDPOINT_MASK_RADIUS / props.viewportScale;

  const mask = createMemo(() => boundsToXYWH(shape().geometry.bounds, maskRadius()));

  // Midpoints of all edges that are long enough. (No support for adding points on touch devices yet!)
  const midpoints = createMemo<Midpoint[]>(() => isTouch ? [] : elements().flatMap(({ rings }, elementIdx) => 
    rings.flatMap(({ points }, ringIdx) => points.flatMap((corner, cornerIdx) => {
      const next = points[(cornerIdx + 1) % points.length]!;
      const point: Vertex = [(corner[0] + next[0]) / 2, (corner[1] + next[1]) / 2];

      return Math.hypot(next[0] - point[0], next[1] - point[1]) > MIN_MIDPOINT_DISTANCE / props.viewportScale
        ? [{ point, elementIdx, ringIdx, cornerIdx }] 
        : [];
    }))
  ));

  const midpoint = createMemo(() => {
    const index = visibleMidpoint();
    return index === undefined || isHandleHovered() ? undefined : midpoints()[index];
  });

  const reclaimFocus = () => {
    if (document.activeElement !== svg) svg.focus();
  }

  const onPointerMove = (evt: PointerEvent) => {
    const candidates = midpoints();

    if (selectedCorners().length || !candidates.length) {
      setVisibleMidpoint(undefined);
      return;
    }

    const [x, y] = props.transform.toImageCoordinates(evt);
    const distanceTo = (pt: Vertex) => Math.hypot(pt[0] - x, pt[1] - y);

    const closest = candidates.reduce((a, b) => distanceTo(a.point) < distanceTo(b.point) ? a : b);

    const threshold = MIDPOINT_HOVER_DISTANCE / props.viewportScale;
    const isNear = distanceTo(closest.point) < threshold ||
      elements().some(({ rings }) => rings.some(({ points }) => points.some(pt => distanceTo(pt) < threshold)));

    setVisibleMidpoint(isNear ? candidates.indexOf(closest) : undefined);
  }

  const onHandlePointerDown = (evt: PointerEvent) => {
    setIsHandleHovered(true);
    evt.preventDefault();
    evt.stopPropagation();
    lastHandleClick = performance.now();
  }

  const onHandlePointerUp = (handle: string, evt: PointerEvent) => {
    if (lastHandleClick === undefined || isTouch || performance.now() - lastHandleClick > CLICK_THRESHOLD) return;
    
    const selected = selectedCorners();
    const contains = selected.includes(handle);
    
    if (evt.metaKey || evt.ctrlKey || evt.shiftKey)
      setSelectedCorners(contains ? selected.filter(h => h !== handle) : [...selected, handle]);
    else
      setSelectedCorners(contains ? (selected.length > 1 ? [handle] : []) : [handle]);
    
    reclaimFocus();
  }

  const onShapePointerUp = () => {
    setSelectedCorners([]);
    reclaimFocus();
  }

  const editShape = (shape: Shape, handle: string, delta: [number, number]): Shape => {
    reclaimFocus();

    const selected = selectedCorners();

    const updated = mapRings(props.getElements(shape), (points, elementIdx, ringIdx) => 
      points.map(([x, y], cornerIdx) => {
        const corner = cornerHandle(elementIdx, ringIdx, cornerIdx);

        // With multiple corners selected, all of them move together
        const move = selected.length > 1
          ? selected.includes(corner)
          : handle === 'SHAPE' || handle === corner;

        return move ? [x + delta[0], y + delta[1]] : [x, y];
      }));

    return props.setElements(shape, updated);
  }

  const onGrabMidpoint = (grab: Grab, midpoint: Accessor<Midpoint>) => (evt: PointerEvent) => {
    evt.stopPropagation();

    const { point, elementIdx, ringIdx, cornerIdx } = midpoint();

    const updated = props.setElements(shape(), mapRings(elements(), (points, e, r) => 
      e === elementIdx && r === ringIdx
        ? [...points.slice(0, cornerIdx + 1), point, ...points.slice(cornerIdx + 1)]
        : points));

    const editor = container.querySelector('.a9s-editor');
    if (!editor) throw new Error('Editor is not mounted');

    grab(cornerHandle(elementIdx, ringIdx, cornerIdx + 1), updated, editor)(evt);
    
    props.onChange({ ...props.annotation.target, selector: updated });
  }

  const onDeleteSelected = (evt: KeyboardEvent) => {
    if (evt.key !== 'Delete' && evt.key !== 'Backspace') return;

    const selected = selectedCorners();
    if (!selected.length) return;

    evt.preventDefault();

    let hasChanged = false;

    const updated = mapRings(elements(), (points, elementIdx, ringIdx) => {
      const remaining = points.filter((_, cornerIdx) => 
        !selected.includes(cornerHandle(elementIdx, ringIdx, cornerIdx)));

      // Leave rings alone that would end up with too few corners
      if (remaining.length === points.length || remaining.length < MIN_CORNERS) return points;

      hasChanged = true;
      return remaining;
    });

    if (!hasChanged) return;

    setSelectedCorners([]);

    props.onChange({ ...props.annotation.target, selector: props.setElements(shape(), updated) });
  }

  onSettled(() => {
    const parent = container.closest('svg');
    if (!parent) throw new Error('Editor must be mounted inside an SVG element');

    svg = parent;
    if (isTouch) return;

    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('keydown', onDeleteSelected);

    return () => {
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('keydown', onDeleteSelected);
    };
  });

  return (
    <g ref={container}>
      <Editor
        target={props.annotation.target}
        transform={props.transform}
        editShape={editShape}
        onChange={props.onChange}
        onGrab={props.onGrab}
        onRelease={props.onRelease}>
        {grab => (
          <>
            <defs>
              <mask id={`${maskId}-outer`}>
                <rect class="mask-bg" x={mask().x} y={mask().y} width={mask().w} height={mask().h} />
                <For each={paths()} keyed={false}>
                  {d => <path class="mask-fg" fill-rule={props.fillRule} d={d()} />}
                </For>
                <Show when={midpoint()}>
                  {m => <circle class="mask-fg" cx={m().point[0]} cy={m().point[1]} r={maskRadius()} />}
                </Show>
              </mask>

              <Show when={midpoint()}>
                {m => (
                  <mask id={`${maskId}-inner`}>
                    <rect class="mask-bg" x={mask().x} y={mask().y} width={mask().w} height={mask().h} />
                    <circle class="mask-fg" cx={m().point[0]} cy={m().point[1]} r={maskRadius()} />
                  </mask>
                )}
              </Show>
            </defs>

            <For each={paths()} keyed={false}>
              {d => (
                <>
                  <path
                    class="a9s-outer"
                    mask={`url(#${maskId}-outer)`}
                    fill-rule={props.fillRule}
                    onPointerDown={grab('SHAPE')}
                    onPointerUp={onShapePointerUp}
                    d={d()} />

                  <path
                    class="a9s-inner a9s-shape-handle"
                    mask={midpoint() ? `url(#${maskId}-inner)` : undefined}
                    style={props.computedStyle}
                    fill-rule={props.fillRule}
                    onPointerDown={grab('SHAPE')}
                    onPointerUp={onShapePointerUp}
                    d={d()} />
                </>
              )}
            </For>

            <For each={elements()} keyed={false}>
              {(element, elementIdx) => (
                <For each={element().rings} keyed={false}>
                  {(ring, ringIdx) => (
                    <For each={ring().points} keyed={false}>
                      {(point, cornerIdx) => {
                        const handle = cornerHandle(elementIdx, ringIdx, cornerIdx);

                        return (
                          <Handle
                            class="a9s-corner-handle"
                            x={point()[0]} y={point()[1]}
                            scale={props.viewportScale}
                            selected={selectedCorners().includes(handle)}
                            onPointerEnter={() => setIsHandleHovered(true)}
                            onPointerLeave={() => setIsHandleHovered(false)}
                            onPointerDown={evt => { onHandlePointerDown(evt); grab(handle)(evt); }}
                            onPointerUp={evt => onHandlePointerUp(handle, evt)} />
                        );
                      }}
                    </For>
                  )}
                </For>
              )}
            </For>

            <Show when={midpoint()}>
              {m => (
                <MidpointHandle
                  x={m().point[0]} y={m().point[1]}
                  scale={props.viewportScale}
                  onPointerDown={onGrabMidpoint(grab, m)} />
              )}
            </Show>
          </>
        )}
      </Editor>
    </g>
  )
  
}
