import { createMemo } from 'solid-js';
import type { Shape } from '../../../model';
import { Editor } from '../editor';
import type { EditorImplementationProps } from '../editor-mount';
import { Handle } from '../handle';

export const PointEditor = (props: EditorImplementationProps) => {
  const point = createMemo(() => {
    const shape = props.annotation.target.selector;
    if (shape.type !== 'POINT')
      throw new Error('Point editor requires a point shape');
    return shape.geometry;
  });

  const editShape = (shape: Shape, _handle: string, [dx, dy]: [number, number]): Shape => {
    if (shape.type !== 'POINT')
      throw new Error('Point editor requires a point shape');

    const x = shape.geometry.x + dx;
    const y = shape.geometry.y + dy;
    return {
      ...shape,
      geometry: { ...shape.geometry, x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
    };
  }

  const getHandlePoints = (shape: Shape): [number, number][] =>
    shape.type === 'POINT' ? [[shape.geometry.x, shape.geometry.y]] : [];

  return (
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
        <Handle
          class="a9s-point-handle"
          x={point().x}
          y={point().y}
          scale={props.viewportScale}
          style={props.computedStyle}
          onPointerDown={grab('SHAPE')} />
      )}
    </Editor>
  );
}
