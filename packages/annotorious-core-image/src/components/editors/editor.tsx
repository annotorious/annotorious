import type { JSX } from '@solidjs/web/jsx-runtime';
import type { SelectorOf } from '@annotorious/core';
import type { RuntimeImageAnnotation, RuntimeImageAnnotationTarget, Shape } from '../../model';
import type { SnapHelper } from '../../snapping';
import type { Transform } from '../transform';

/** Global configuration options **/
export type EditorConfigOptions<T extends Record<string, unknown> = Record<string, unknown>> = T | undefined;

/** Editor component props at runtime **/
export type Grab = (handle: string, initial?: Shape, captureTarget?: Element) => (evt: PointerEvent) => void;

interface EditorProps<T extends RuntimeImageAnnotation = RuntimeImageAnnotation> {

  children: (grab: Grab) => JSX.Element;
  
  target: RuntimeImageAnnotationTarget<SelectorOf<T>>;

  transform: Transform;

  editShape(shape: Shape, handle: string, delta: [number, number]): Shape;

  /**
   * Returns the points the given handle moves, in their initial position. 
   * Enables snapping: the Editor snaps these points, and corrects the delta
   * passed to `editShape` accordingly. Return an empty list to disable
   * snapping for a handle.
   */
  getHandlePoints?: ((shape: Shape, handle: string) => [number, number][]) | undefined;

  snap?: SnapHelper | undefined;

  onChange(updated: RuntimeImageAnnotationTarget<SelectorOf<T>>): void;

  onGrab?: ((evt: PointerEvent, handle?: string) => void) | undefined;

  onRelease?: ((evt: PointerEvent) => void) | undefined;

}

/**
 * Corrects a drag delta so that the handle points snap. Snaps where the 
 * handle ends up, not the pointer, which may be off-center on the handle.
 */
export const snapDelta = (
  snap: SnapHelper, 
  handlePoints: [number, number][], 
  [dx, dy]: [number, number]
): [number, number] => {
  if (handlePoints.length === 0) return [dx, dy];
  const [sx, sy] = snap.offset(handlePoints.map(([x, y]) => [x + dx, y + dy]));
  return [dx + sx, dy + sy];
}

export const Editor = (props: EditorProps) => {
  let grabbed: { 
    handle: string, 
    initial: Shape, 
    origin: [number, number], 
    handlePoints: [number, number][],
    pointerId: number, 
    target: Element 
  } | undefined;

  const grab: Grab = (handle, initial, captureTarget) => evt => {
    const target = captureTarget ?? evt.target as Element;
    const shape = initial ?? props.target.selector;

    grabbed = { 
      handle, 
      initial: shape,
      origin: props.transform.toImageCoordinates(evt),
      handlePoints: props.getHandlePoints?.(shape, handle) ?? [],
      pointerId: evt.pointerId,
      target
    };

    target.setPointerCapture(evt.pointerId);
    props.onGrab?.(evt, handle);
  }

  const onPointerMove = (evt: PointerEvent) => {
    if (!grabbed || evt.pointerId !== grabbed.pointerId) return;

    const [x, y] = props.transform.toImageCoordinates(evt);
    const raw: [number, number] = [x - grabbed.origin[0], y - grabbed.origin[1]];
    const delta = props.snap ? snapDelta(props.snap, grabbed.handlePoints, raw) : raw;

    const updated = props.editShape(grabbed.initial, grabbed.handle, delta);
    props.onChange({ ...props.target, selector: updated });
  }

  const onRelease = (evt: PointerEvent) => {
    if (!grabbed || evt.pointerId !== grabbed.pointerId) return;
    const { target } = grabbed;
    if (target.hasPointerCapture(evt.pointerId))
      target.releasePointerCapture(evt.pointerId);
    grabbed = undefined;
    props.onRelease?.(evt);
  }

  return (
    <g
      class="a9s-editor a9s-annotation selected"
      onPointerMove={onPointerMove}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}>
      {props.children(grab)}
    </g>
  )

}