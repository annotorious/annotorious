import { createMemo } from 'solid-js';
import type { Point, Shape } from '../../../model';
import { Editor } from '../editor';
import type { EditorImplementationProps } from '../editor-mount';
import { Handle } from '../handle';

const asPoint = (shape: Shape): Point => {
  if (shape.type !== 'POINT')
    throw new Error('Point editor requires a point shape');
  return shape;
}

export const PointEditor = (props: EditorImplementationProps) => {
  const geom = createMemo(() => asPoint(props.annotation.target.selector).geometry);

  const editShape = (shape: Shape, _handle: string, [dx, dy]: [number, number]): Shape => {
    const point = asPoint(shape);

    const x = point.geometry.x + dx;
    const y = point.geometry.y + dy;
    return {
      ...point,
      geometry: { ...point.geometry, x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
    };
  }

  return (
    <Editor
      target={props.annotation.target}
      transform={props.transform}
      editShape={editShape}
      onChange={props.onChange}
      onGrab={props.onGrab}
      onRelease={props.onRelease}>
      {grab => (
        <Handle
          class="a9s-point-handle"
          x={geom().x}
          y={geom().y}
          scale={props.viewportScale}
          style={props.computedStyle}
          onPointerDown={grab('SHAPE')} />
      )}
    </Editor>
  );
}
