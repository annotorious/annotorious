import { createMemo, createSignal, createUniqueId, For, onSettled, Show, type Accessor } from 'solid-js';
import { boundsFromPoints, boundsToXYWH, type Polygon, type Shape } from '../../../model';
import { isTouch } from '../../utils';
import { Editor, type Grab } from '../editor';
import type { EditorImplementationProps } from '../editor-mount';
import { Handle } from '../handle';
import { MidpointHandle } from '../handle-midpoint';

export const PolygonEditor = (props: EditorImplementationProps) => {
  let container!: SVGGElement;
  let svg: SVGSVGElement;
  let lastHandleClick: number | undefined;

  const [selectedCorners, setSelectedCorners] = createSignal<number[]>([]);
  const [visibleMidpoint, setVisibleMidpoint] = createSignal<number>();
  const [isHandleHovered, setIsHandleHovered] = createSignal(false);

  const maskId = `polygon-mask-${createUniqueId()}`;

  const polygon = createMemo(() => {
    const shape = props.annotation.target.selector;
    if (shape.type !== 'POLYGON')
      throw new Error('Polygon editor requires a polygon shape');
    return shape;
  });
  
  const points = createMemo(() => polygon().geometry.points);
  const pointString = createMemo(() => points().map(point => point.join(',')).join(' '));

  const mask = createMemo(() => boundsToXYWH(polygon().geometry.bounds, 4.5 / props.viewportScale));
  
  const midpoints = createMemo(() => isTouch ? [] : points().map((point, index, vertices) => {
    const next = vertices[(index + 1) % vertices.length]!;
    const midpoint: [number, number] = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
    return {
      point: midpoint,
      visible: Math.hypot(next[0] - midpoint[0], next[1] - midpoint[1]) > 12 / props.viewportScale
    };
  }));

  const midpoint = createMemo(() => {
    const index = visibleMidpoint();
    return index === undefined || isHandleHovered() ? undefined : midpoints()[index];
  });

  const reclaimFocus = () => {
    if (document.activeElement !== svg) svg.focus();
  }

  const onPointerMove = (evt: PointerEvent) => {
    const vertices = points();
    
    const candidates = midpoints()
      .map((value, index) => ({ ...value, index })).filter(m => m.visible);

    if (selectedCorners().length || !vertices.length || !candidates.length) {
      setVisibleMidpoint(undefined);
      return;
    }

    const [x, y] = props.transform.toImageCoordinates(evt);
    const distanceSq = (pt: [number, number]) => (pt[0] - x) ** 2 + (pt[1] - y) ** 2;

    const closestCorner = vertices.reduce((a, b) => distanceSq(a) < distanceSq(b) ? a : b);
    const closest = candidates.reduce((a, b) => distanceSq(a.point) < distanceSq(b.point) ? a : b);

    const threshold = (1000 / props.viewportScale) ** 2;

    setVisibleMidpoint(distanceSq(closestCorner) < threshold || distanceSq(closest.point) < threshold
      ? closest.index
      : undefined);
  }

  const onHandlePointerDown = (evt: PointerEvent) => {
    setIsHandleHovered(true);
    evt.preventDefault();
    evt.stopPropagation();
    lastHandleClick = performance.now();
  }

  const onHandlePointerUp = (index: number, evt: PointerEvent) => {
    if (lastHandleClick === undefined || isTouch || performance.now() - lastHandleClick > 250) return;
    
    const selected = selectedCorners();
    const contains = selected.includes(index);
    
    if (evt.metaKey || evt.ctrlKey || evt.shiftKey)
      setSelectedCorners(contains ? selected.filter(i => i !== index) : [...selected, index]);
    else
      setSelectedCorners(contains ? (selected.length > 1 ? [index] : []) : [index]);
    
    reclaimFocus();
  }

  const editShape = (shape: Shape, handle: string, delta: [number, number]): Shape => {
    if (shape.type !== 'POLYGON')
      throw new Error('Polygon editor requires a polygon shape');
    
    reclaimFocus();

    const selected = selectedCorners();

    const vertices: [number, number][] = shape.geometry.points.map(([x, y], index) => {
      const move = selected.length > 1
        ? selected.includes(index)
        : handle === 'SHAPE' || handle === `HANDLE-${index}`;
      return move ? [x + delta[0], y + delta[1]] : [x, y];
    });

    return { 
      ...shape, 
      geometry: { 
        ...shape.geometry, 
        points: vertices, 
        bounds: boundsFromPoints(vertices) 
      } 
    };
  }

  // Mirrors which vertices editShape moves
  const getHandlePoints = (shape: Shape, handle: string): [number, number][] => {
    if (shape.type !== 'POLYGON') return [];

    const vertices = shape.geometry.points;
    const selected = selectedCorners();

    if (selected.length > 1)
      return vertices.filter((_, index) => selected.includes(index));

    if (handle === 'SHAPE')
      return vertices;

    const vertex = handle.startsWith('HANDLE-') 
      ? vertices[Number(handle.slice('HANDLE-'.length))] 
      : undefined;

    return vertex ? [vertex] : [];
  }

  const updatePoints = (vertices: [number, number][]): Polygon => ({
    ...polygon(),
    geometry: { 
      ...polygon().geometry, 
      points: vertices, 
      bounds: boundsFromPoints(vertices) 
    }
  });

  const onGrabMidpoint = (grab: Grab, midpoint: Accessor<{ point: [number, number] }>) => (evt: PointerEvent) => {
    evt.stopPropagation();

    const index = visibleMidpoint()!;
    const vertices = [...points().slice(0, index + 1), midpoint().point, ...points().slice(index + 1)];
    const updated = updatePoints(vertices);

    const editor = container.querySelector('.a9s-editor');
    if (!editor) throw new Error('Polygon editor is not mounted');

    grab(`HANDLE-${index + 1}`, updated, editor)(evt);
    
    props.onChange({ ...props.annotation.target, selector: updated });
  }

  const onDeleteSelected = (evt: KeyboardEvent) => {
    if (evt.key !== 'Delete' && evt.key !== 'Backspace') return;

    const selected = selectedCorners();
    if (!selected.length) return;

    evt.preventDefault();

    if (points().length - selected.length < 3) return;

    const updated = updatePoints(points().filter((_, index) => !selected.includes(index)));
    setSelectedCorners([]);

    props.onChange({ ...props.annotation.target, selector: updated });
  }

  onSettled(() => {
    const parent = container.closest('svg');
    if (!parent) throw new Error('Polygon editor must be mounted inside an SVG element');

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
        getHandlePoints={getHandlePoints}
        snap={props.snap}
        onChange={props.onChange}
        onGrab={props.onGrab}
        onRelease={props.onRelease}>
        {grab => (
          <>
            <defs>
              <mask id={`${maskId}-outer`}>
                <rect class="mask-bg" x={mask().x} y={mask().y} width={mask().w} height={mask().h} />
                <polygon class="mask-fg" points={pointString()} />
                <Show when={midpoint()}>
                  {m => <circle class="mask-fg" cx={m().point[0]} cy={m().point[1]} r={4.5 / props.viewportScale} />}
                </Show>
              </mask>

              <Show when={midpoint()}>
                {m => (
                  <mask id={`${maskId}-inner`}>
                    <rect class="mask-bg" x={mask().x} y={mask().y} width={mask().w} height={mask().h} />
                    <circle class="mask-fg" cx={m().point[0]} cy={m().point[1]} r={4.5 / props.viewportScale} />
                  </mask>
                )}
              </Show>
            </defs>

            <polygon
              class="a9s-outer"
              mask={`url(#${maskId}-outer)`}
              onPointerDown={grab('SHAPE')}
              onPointerUp={() => { setSelectedCorners([]); reclaimFocus(); }}
              points={pointString()} />

            <polygon
              class="a9s-inner a9s-shape-handle"
              mask={midpoint() ? `url(#${maskId}-inner)` : undefined}
              style={props.computedStyle}
              onPointerDown={grab('SHAPE')}
              onPointerUp={() => { setSelectedCorners([]); reclaimFocus(); }}
              points={pointString()} />

            <For each={points()} keyed={false}>
              {(point, index) => (
                <Handle
                  class="a9s-corner-handle"
                  x={point()[0]} y={point()[1]}
                  scale={props.viewportScale}
                  selected={selectedCorners().includes(index)}
                  onPointerEnter={() => setIsHandleHovered(true)}
                  onPointerLeave={() => setIsHandleHovered(false)}
                  onPointerDown={evt => { onHandlePointerDown(evt); grab(`HANDLE-${index}`)(evt); }}
                  onPointerUp={evt => onHandlePointerUp(index, evt)} />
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
