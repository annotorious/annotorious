import { untrack } from 'solid-js';
import { distance, type Point } from '../../../model';
import type { DrawingToolProps } from '../drawing-tool';

export const PointTool = (props: DrawingToolProps) => {
  let down: { pointerId: number, timeStamp: number, x: number, y: number } | undefined;

  const onPointerDown = (event: Event) => {
    const evt = event as PointerEvent;
    if (evt.button !== 0 || !evt.isPrimary) return;

    down = { 
      pointerId: evt.pointerId, 
      timeStamp: evt.timeStamp, 
      x: evt.clientX, 
      y: evt.clientY 
    };
  }

  const onPointerUp = (event: Event) => {
    const evt = event as PointerEvent;
    if (!down || down.pointerId !== evt.pointerId || evt.button !== 0) return;

    const start = down;
    down = undefined;

    const moved = distance([start.x, start.y], [evt.clientX, evt.clientY]);
    if (evt.timeStamp - start.timeStamp > 300 || moved >= 5) return;

    const [x, y] = props.snap.point(props.transform.toImageCoordinates(evt));

    const point: Point = {
      type: 'POINT',
      geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
    };

    props.onStart(point);
    evt.stopImmediatePropagation();
    props.onComplete(point);
  }

  const onPointerCancel = (event: Event) => {
    const evt = event as PointerEvent;
    if (down?.pointerId === evt.pointerId) down = undefined;
  }

  untrack(() => {
    props.addEventListener('pointerdown', onPointerDown, true);
    props.addEventListener('pointerup', onPointerUp, true);
    props.addEventListener('pointercancel', onPointerCancel, true);
  });

  return null;
}
