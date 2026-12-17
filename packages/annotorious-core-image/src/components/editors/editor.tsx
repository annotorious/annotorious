import type { JSX } from '@solidjs/web/jsx-runtime';
import type { SelectorOf } from '@annotorious/core';
import type { RuntimeImageAnnotation, RuntimeImageAnnotationTarget, Shape } from '../../model';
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

  onChange(updated: RuntimeImageAnnotationTarget<SelectorOf<T>>): void;

  onGrab?: ((evt: PointerEvent, handle?: string) => void) | undefined;

  onRelease?: ((evt: PointerEvent) => void) | undefined;

}

export const Editor = (props: EditorProps) => {
  let grabbed: { handle: string, initial: Shape, origin: [number, number], pointerId: number, target: Element } | undefined;

  const grab: Grab = (handle, initial, captureTarget) => evt => {
    const target = captureTarget ?? evt.target as Element;
    grabbed = { 
      handle, 
      initial: initial ?? props.target.selector,
      origin: props.transform.toImageCoordinates(evt),
      pointerId: evt.pointerId,
      target
    };

    target.setPointerCapture(evt.pointerId);
    props.onGrab?.(evt, handle);
  }

  const onPointerMove = (evt: PointerEvent) => {
    if (!grabbed || evt.pointerId !== grabbed.pointerId) return;

    const [x, y] = props.transform.toImageCoordinates(evt);
    const delta: [number, number] = [x - grabbed.origin[0], y - grabbed.origin[1]];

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