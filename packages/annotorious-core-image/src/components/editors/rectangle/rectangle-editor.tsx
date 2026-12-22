import { createMemo, createUniqueId, onSettled } from 'solid-js';
import { Editor } from '../editor';
import type { EditorImplementationProps } from '../editor-mount';
import { Handle } from '../handle';
import { 
  boundsFromPoints, 
  boundsToXYWH, 
  rotateRectangle, 
  type RectangleGeometry, 
  type Shape 
} from '../../../model';
import { 
  angleFromPoints,
  getRotationHandlePosition, 
  snapAngle, 
  transformDeltaToLocalCoords 
} from './rectangle-utils';

export const RectangleEditor = (props: EditorImplementationProps) => {
  let shiftPressed = false;

  const maskId = `rect-mask-${createUniqueId()}`;

  const scale = () => props.viewportScale;

  const rotationHandleOffset = () => 20 / scale();

  const geom = createMemo(() => props.annotation.target.selector.geometry as RectangleGeometry);

  const corners = createMemo(() => {
    const { x, y, w, h, rot } = geom();
    return rotateRectangle(x, y, w, h, rot);
  });

  const points = createMemo(() => corners().map(c => `${c[0]},${c[1]}`).join(' '));

  const rotationHandlePos = createMemo(() =>
    getRotationHandlePosition(geom(), rotationHandleOffset()));

  // Midpoint of the top edge, where the rotation handle line starts
  const rotationAnchor = createMemo(() => {
    const [a, b] = corners();
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });

  const mask = createMemo(() => boundsToXYWH(geom().bounds, 5 / scale()));

  const editShape = (rectangle: Shape, handle: string, delta: [number, number]): Shape => {
    if (rectangle.type !== 'RECTANGLE')
      throw new Error('Rectangle editor requires a rectangle shape');

    const initial = rectangle.geometry;
    let { x, y, w, h, rot = 0 } = initial;

    const [dx, dy] = delta;

    if (handle === 'ROTATION') {
      const handlePos = getRotationHandlePosition(initial, rotationHandleOffset());

      // Handle position after moving by delta
      const currentHandleX = handlePos[0] + dx;
      const currentHandleY = handlePos[1] + dy;

      // Calculate the new rotation angle
      const center: [number, number] = [x + w / 2, y + h / 2];
      rot += angleFromPoints([handlePos[0], handlePos[1]], [currentHandleX, currentHandleY], center);

      // Snap to 10 degrees if SHIFT is held
      if (shiftPressed)
        rot = snapAngle(rot);

      // Normalizes the angle to be strictly between 0 and 2π
      const TWO_PI = 2 * Math.PI;
      rot = ((rot % TWO_PI) + TWO_PI) % TWO_PI;
    } else if (handle === 'SHAPE') {
      // Moving the entire shape - translate it without rotation change
      x += dx;
      y += dy;
    } else {
      // Edge or corner handle - resize in local (rotated) coordinate space
      let localX0 = 0;
      let localY0 = 0;
      let localX1 = w;
      let localY1 = h;

      const [localDx, localDy] = rot !== 0
        ? transformDeltaToLocalCoords(dx, dy, rot)
        : [dx, dy];

      switch (handle) {
        case 'TOP':
        case 'TOP_LEFT':
        case 'TOP_RIGHT':
          localY0 += localDy;
          break;
        case 'BOTTOM':
        case 'BOTTOM_LEFT':
        case 'BOTTOM_RIGHT':
          localY1 += localDy;
          break;
      }

      switch (handle) {
        case 'LEFT':
        case 'TOP_LEFT':
        case 'BOTTOM_LEFT':
          localX0 += localDx;
          break;
        case 'RIGHT':
        case 'TOP_RIGHT':
        case 'BOTTOM_RIGHT':
          localX1 += localDx;
          break;
      }

      // The center shifts as edges move - calculate new center in local space
      const newLocalCx = (localX0 + localX1) / 2;
      const newLocalCy = (localY0 + localY1) / 2;

      w = Math.abs(localX1 - localX0);
      h = Math.abs(localY1 - localY0);

      // Rotate the local center offset back to world space
      const offsetX = newLocalCx - initial.w / 2;
      const offsetY = newLocalCy - initial.h / 2;

      const cos = Math.cos(rot);
      const sin = Math.sin(rot);

      const worldCx = initial.x + initial.w / 2 + offsetX * cos - offsetY * sin;
      const worldCy = initial.y + initial.h / 2 + offsetX * sin + offsetY * cos;

      x = worldCx - w / 2;
      y = worldCy - h / 2;
    }

    // Bounds of the NEW geometry
    const bounds = boundsFromPoints(rotateRectangle(x, y, w, h, rot));

    return {
      ...rectangle,
      geometry: { x, y, w, h, rot, bounds }
    };
  }

  const getHandlePoints = (shape: Shape, handle: string): [number, number][] => {
    if (shape.type !== 'RECTANGLE') return [];

    const { x, y, w, h, rot = 0 } = shape.geometry;
    const [tl, tr, br, bl] = rotateRectangle(x, y, w, h, rot);

    if (handle === 'SHAPE') return [tl, tr, br, bl];

    // Resize snapping is only supported for axis-aligned rectangles (for now)
    if (rot !== 0) return [];

    // Edge handles: editShape ignores the delta component along the edge
    switch (handle) {
      case 'TOP_LEFT': return [tl];
      case 'TOP_RIGHT': return [tr];
      case 'BOTTOM_RIGHT': return [br];
      case 'BOTTOM_LEFT': return [bl];
      case 'TOP': return [tl, tr];
      case 'RIGHT': return [tr, br];
      case 'BOTTOM': return [br, bl];
      case 'LEFT': return [bl, tl];
      default: return []; // ROTATION
    }
  }

  // Track SHIFT key
  onSettled(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Shift') shiftPressed = true;
    }

    const onKeyUp = (evt: KeyboardEvent) => {
      if (evt.key === 'Shift') shiftPressed = false;
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  return (
    <Editor 
      target={props.annotation.target}
      editShape={editShape}
      getHandlePoints={getHandlePoints}
      snap={props.snap}
      transform={props.transform}
      onGrab={props.onGrab}
      onRelease={props.onRelease}
      onChange={props.onChange}>
      {grab => (
        <>
          <defs>
            <mask id={maskId}>
              <rect class="mask-bg" x={mask().x} y={mask().y} width={mask().w} height={mask().h} />
              <polygon class="mask-fg" points={points()} />
            </mask>
          </defs>

          <g class="a9s-rotation-handle-group">
            <line
              class="a9s-rotation-handle-line-bg"
              x1={rotationAnchor()[0]}
              y1={rotationAnchor()[1]}
              x2={rotationHandlePos()[0]}
              y2={rotationHandlePos()[1]}
              pointer-events="none" />

            <line
              class="a9s-rotation-handle-line-fg"
              x1={rotationAnchor()[0]}
              y1={rotationAnchor()[1]}
              x2={rotationHandlePos()[0]}
              y2={rotationHandlePos()[1]}
              pointer-events="none" />

            <Handle
              class="a9s-rotation-handle"
              onPointerDown={grab('ROTATION')}
              x={rotationHandlePos()[0]} y={rotationHandlePos()[1]}
              scale={scale()} />
          </g>

          <g>
            <polygon
              class="a9s-outer"
              mask={`url(#${maskId})`}
              onPointerDown={grab('SHAPE')}
              points={points()} />

            <polygon
              class="a9s-inner a9s-shape-handle"
              style={props.computedStyle}
              onPointerDown={grab('SHAPE')}
              points={points()} />
          </g>

          <line
            class="a9s-edge-handle a9s-edge-handle-top"
            x1={corners()[0][0]} y1={corners()[0][1]}
            x2={corners()[1][0]} y2={corners()[1][1]}
            onPointerDown={grab('TOP')} />

          <line
            class="a9s-edge-handle a9s-edge-handle-right"
            x1={corners()[1][0]} y1={corners()[1][1]}
            x2={corners()[2][0]} y2={corners()[2][1]}
            onPointerDown={grab('RIGHT')} />

          <line
            class="a9s-edge-handle a9s-edge-handle-bottom"
            x1={corners()[2][0]} y1={corners()[2][1]}
            x2={corners()[3][0]} y2={corners()[3][1]}
            onPointerDown={grab('BOTTOM')} />

          <line
            class="a9s-edge-handle a9s-edge-handle-left"
            x1={corners()[3][0]} y1={corners()[3][1]}
            x2={corners()[0][0]} y2={corners()[0][1]}
            onPointerDown={grab('LEFT')} />

          <Handle
            class="a9s-corner-handle-topleft"
            onPointerDown={grab('TOP_LEFT')}
            x={corners()[0][0]} y={corners()[0][1]}
            scale={scale()} />

          <Handle
            class="a9s-corner-handle-topright"
            onPointerDown={grab('TOP_RIGHT')}
            x={corners()[1][0]} y={corners()[1][1]}
            scale={scale()} />

          <Handle
            class="a9s-corner-handle-bottomright"
            onPointerDown={grab('BOTTOM_RIGHT')}
            x={corners()[2][0]} y={corners()[2][1]}
            scale={scale()} />

          <Handle
            class="a9s-corner-handle-bottomleft"
            onPointerDown={grab('BOTTOM_LEFT')}
            x={corners()[3][0]} y={corners()[3][1]}
            scale={scale()} />
        </>
      )}
    </Editor>
  )

}