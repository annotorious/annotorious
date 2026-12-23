import { For, Match, Switch } from 'solid-js';
import {
  computeSVGPath,
  multipolygonElementToPath,
  type RectangleGeometry,
  type Shape,
  type ShapeOf,
  type ShapeType
} from '@annotorious/core-image';

/** Point radius, in screen pixels **/
export const POINT_RADIUS = 4;

export interface ShapeElementProps {

  shape: Shape;

  class: string;

  style?: string | undefined;

  /** Screen pixels per image pixel **/
  viewportScale: number;

}

const ofType = <T extends ShapeType>(shape: Shape, type: T) =>
  shape.type === type ? shape as ShapeOf<T> : undefined;

const toPoints = (points: [number, number][]) =>
  points.map(xy => xy.join(',')).join(' ');

const rotation = ({ x, y, w, h, rot }: RectangleGeometry) => rot
  ? `rotate(${rot * 180 / Math.PI} ${x + w / 2} ${y + h / 2})`
  : undefined;

/** Renders the SVG element(s) for a shape, in image pixel coordinates **/
export const ShapeElement = (props: ShapeElementProps) => (
  <Switch>
    <Match when={ofType(props.shape, 'RECTANGLE')}>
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

    <Match when={ofType(props.shape, 'POLYGON')}>
      {polygon => (
        <polygon
          class={props.class}
          style={props.style}
          points={toPoints(polygon().geometry.points)} />
      )}
    </Match>

    <Match when={ofType(props.shape, 'ELLIPSE')}>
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

    <Match when={ofType(props.shape, 'POINT')}>
      {point => (
        <circle
          class={props.class}
          style={props.style}
          cx={point().geometry.x}
          cy={point().geometry.y}
          r={POINT_RADIUS / props.viewportScale} />
      )}
    </Match>

    <Match when={ofType(props.shape, 'MULTIPOLYGON')}>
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

    <Match when={ofType(props.shape, 'POLYLINE')}>
      {polyline => (
        <path
          class={[props.class, polyline().geometry.closed ? 'closed' : 'open']}
          style={props.style}
          d={computeSVGPath(polyline().geometry)} />
      )}
    </Match>
  </Switch>
)
