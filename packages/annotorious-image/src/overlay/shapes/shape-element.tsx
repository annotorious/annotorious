import { For, Match, Switch } from 'solid-js';
import {
  computeSVGPath,
  multipolygonElementToPath,
  type RectangleGeometry,
  type Shape
} from '@annotorious/core-image';

export const POINT_RADIUS = 4;

export interface ShapeElementProps {

  shape: Shape;

  class: string;

  style?: string | undefined;

  viewportScale: number;

}

const toPoints = (points: [number, number][]) =>
  points.map(xy => xy.join(',')).join(' ');

const rotation = ({ x, y, w, h, rot }: RectangleGeometry) => rot
  ? `rotate(${rot * 180 / Math.PI} ${x + w / 2} ${y + h / 2})`
  : undefined;

export const ShapeElement = (props: ShapeElementProps) => (
  <Switch>
    <Match when={props.shape.type === 'RECTANGLE' && props.shape}>
      {rect => (
        <rect
          class={props.class}
          style={props.style}
          transform={rotation(rect().geometry)}
          x={rect().geometry.x}
          y={rect().geometry.y}
          width={rect().geometry.w}
          height={rect().geometry.h} />
      )}
    </Match>

    <Match when={props.shape.type === 'POLYGON' && props.shape}>
      {polygon => (
        <polygon
          class={props.class}
          style={props.style}
          points={toPoints(polygon().geometry.points)} />
      )}
    </Match>

    <Match when={props.shape.type === 'ELLIPSE' && props.shape}>
      {ellipse => (
        <ellipse
          class={props.class}
          style={props.style}
          cx={ellipse().geometry.cx}
          cy={ellipse().geometry.cy}
          rx={ellipse().geometry.rx}
          ry={ellipse().geometry.ry} />
      )}
    </Match>

    <Match when={props.shape.type === 'POINT' && props.shape}>
      {point => (
        <circle
          class={props.class}
          style={props.style}
          cx={point().geometry.x}
          cy={point().geometry.y}
          r={POINT_RADIUS / props.viewportScale} />
      )}
    </Match>

    <Match when={props.shape.type === 'MULTIPOLYGON' && props.shape}>
      {multi => (
        <For each={multi().geometry.polygons}>
          {element => (
            <path
              class={props.class}
              style={props.style}
              fill-rule="evenodd"
              d={multipolygonElementToPath(element)} />
          )}
        </For>
      )}
    </Match>

    <Match when={props.shape.type === 'POLYLINE' && props.shape}>
      {polyline => (
        <path
          class={[props.class, polyline().geometry.closed ? 'closed' : 'open']}
          style={props.style}
          d={computeSVGPath(polyline().geometry)} />
      )}
    </Match>
  </Switch>
)
