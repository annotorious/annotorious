import { OrthographicView, Viewport } from '@deck.gl/core';
import type { OrthographicViewport } from '@deck.gl/core';
import { Matrix4 } from '@math.gl/core';
import type { OrientationMatrix } from '../../utils';

type OrientedOrthographicViewportOptions = NonNullable<ConstructorParameters<typeof Viewport>[0]> & {

  /** Viewport center, in world coordinates */
  target?: [number, number, number];

  /** Viewer rotation & flip, applied around the target **/
  orientation?: OrientationMatrix;

  near?: number;

  far?: number;

};

const LOOK_AT = new Matrix4().lookAt({ eye: [0, 0, 1] });

/**
 * Like Deck's OrthographicViewport (with flipY), but supports rotation & flip as
 * part of the camera. That way, viewer rotation and flip only change the view
 * state, which Deck applies synchronously. (Layer changes, in contrast, are only
 * applied in Deck's next animation frame, which would make the annotation layer
 * lag behind the OSD image.)
 */
class OrientedOrthographicViewport extends Viewport {

  constructor(props: OrientedOrthographicViewportOptions) {
    const {
      longitude: _longitude,
      latitude: _latitude,
      width = 1,
      height = 1,
      near = 0.1,
      far = 1000,
      zoom = 0,
      target = [0, 0, 0],
      orientation = [1, 0, 0, 1],
      ...rest
    } = props;

    const scale = Math.pow(2, zoom);

    // CSS order [a, b, c, d] is column-major, like Matrix4
    const [a, b, c, d] = orientation;

    const orientationMatrix = new Matrix4([
      a, b, 0, 0,
      c, d, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);

    // Note that the base Viewport appends the translation by -position. I.e.
    // the orientation is applied around the target.
    super({
      ...rest,
      width,
      height,
      position: target,
      viewMatrix: LOOK_AT.clone().scale([scale, -scale, scale]).multiplyRight(orientationMatrix),
      projectionMatrix: new Matrix4().ortho({
        left: -(width || 1) / 2,
        right: (width || 1) / 2,
        bottom: -(height || 1) / 2,
        top: (height || 1) / 2,
        near,
        far
      }),
      zoom
    });
  }

}

/**
 * OrthographicView that accepts an additional (optional) `orientation` matrix
 * in its view state.
 */
export class OrientedOrthographicView extends OrthographicView {

  static override displayName = 'OrientedOrthographicView';

  // Deck's typing requires OrthographicViewport here, but any Viewport works.
  override getViewportType() {
    return OrientedOrthographicViewport as unknown as typeof OrthographicViewport;
  }

}
