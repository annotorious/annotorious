import OpenSeadragon from 'openseadragon';
import { Matrix4 } from '@math.gl/core';
import type { Bounds, Shape } from '@annotorious/core-image';
import { transformShape } from './shape-utils';

/** Subset of Viewport we need for coordinate conversions **/
type ViewportLike = Pick<OpenSeadragon.Viewport,
  'getContainerSize' | 'getFlip' | 'pixelFromPoint' | 'pointFromPixel'>;

/** Subset of TiledImage we need for coordinate conversions **/
type TiledImageLike = {

  getContentSize: () => OpenSeadragon.Point;

  getRotation: (current?: boolean) => number;

  imageToViewportCoordinates: (
    position: OpenSeadragon.Point,
    current?: boolean
  ) => OpenSeadragon.Point;

  viewportToImageCoordinates: (
    position: OpenSeadragon.Point,
    current?: boolean
  ) => OpenSeadragon.Point;

  viewer: {
    viewport: ViewportLike
  }

};

/**
 * Screen layout of an image. (left, top) is the screen position of the image 
 * origin, (width, height) the image size at the current scale, before applying
 * orientation. `orientation` is a CSS-style 2x2 matrix [a, b, c, d] that 
 * represents the viewer rotation and flip. Without rotation and flip, the 
 * orientation is [1, 0, 0, 1] and (left, top, width, height) is the screen 
 * bounding box.
 */
export interface ImageScreenLayout {

  left: number;

  top: number;

  width: number;

  height: number;

  scale: number;

  orientation: [number, number, number, number];

}

export interface FitBoundsOptions {

  immediately?: boolean;

  padding?: number | [number, number, number, number];

}

/**
 * OSD's pixelFromPoint/pointFromPixel include viewer rotation, but not flip.
 * Flip mirrors the rendered result horizontally around the container center.
 */
const mirrorX = (viewport: Pick<ViewportLike, 'getContainerSize' | 'getFlip'>, pixel: OpenSeadragon.Point) =>
  viewport.getFlip()
    ? new OpenSeadragon.Point(viewport.getContainerSize().x - pixel.x, pixel.y)
    : pixel;

/** Converts OSD viewport coordinates to viewer-element pixels, incl. rotation and flip **/
export const viewportToScreenPoint = (
  viewport: ViewportLike,
  point: OpenSeadragon.Point
): OpenSeadragon.Point => mirrorX(viewport, viewport.pixelFromPoint(point, true));

/** Converts viewer-element pixels to OSD viewport coordinates, incl. rotation and flip **/
export const screenToViewportPoint = (
  viewport: ViewportLike,
  pixel: OpenSeadragon.Point
): OpenSeadragon.Point => viewport.pointFromPixel(mirrorX(viewport, pixel), true);

export const imageToScreenPoint = (
  tiledImage: TiledImageLike,
  x: number,
  y: number
): OpenSeadragon.Point => {
  const viewportPoint = tiledImage.imageToViewportCoordinates(
    new OpenSeadragon.Point(x, y),
    true
  );
  return viewportToScreenPoint(tiledImage.viewer.viewport, viewportPoint);
}

export const screenToImagePoint = (
  tiledImage: TiledImageLike,
  x: number,
  y: number
): OpenSeadragon.Point => {
  const viewportPoint = screenToViewportPoint(
    tiledImage.viewer.viewport,
    new OpenSeadragon.Point(x, y)
  );
  return tiledImage.viewportToImageCoordinates(viewportPoint, true);
}

export const getImageScreenLayout = (
  tiledImage: TiledImageLike
): ImageScreenLayout => {
  if (tiledImage.getRotation(true) !== 0)
    throw new Error('Rotated TiledImages are not supported');

  const size = tiledImage.getContentSize();
  const origin = imageToScreenPoint(tiledImage, 0, 0);
  const unitX = imageToScreenPoint(tiledImage, 1, 0);
  const unitY = imageToScreenPoint(tiledImage, 0, 1);

  // Image axes in screen space
  const ax = unitX.x - origin.x;
  const ay = unitX.y - origin.y;
  const cx = unitY.x - origin.x;
  const cy = unitY.y - origin.y;

  const scale = Math.hypot(ax, ay);
  const s = scale || 1;

  return {
    left: origin.x,
    top: origin.y,
    width: size.x * scale,
    height: size.y * scale,
    scale,
    orientation: [ax / s, ay / s, cx / s, cy / s]
  };
}

/** Maps a point in image pixel coordinates to screen pixels, using a precomputed layout **/
export const layoutToScreenPoint = (
  layout: ImageScreenLayout,
  x: number,
  y: number
): [number, number] => {
  const [a, b, c, d] = layout.orientation;
  return [
    layout.left + (a * x + c * y) * layout.scale,
    layout.top + (b * x + d * y) * layout.scale
  ];
}

/** SVG transform attribute that maps image pixel coordinates to screen pixels **/
export const layoutToSVGTransform = (layout: ImageScreenLayout) => {
  const [a, b, c, d] = layout.orientation.map(v => v * layout.scale);
  return `matrix(${a} ${b} ${c} ${d} ${layout.left} ${layout.top})`;
}

/** 
 * CSS transform (with transform-origin 0 0) that applies viewer rotation and 
 * flip to an element positioned at (left, top) with size (width, height).
 */
export const layoutToCSSTransform = (layout: ImageScreenLayout) => {
  const [a, b, c, d] = layout.orientation;
  return a === 1 && b === 0 && c === 0 && d === 1
    ? undefined : `matrix(${a}, ${b}, ${c}, ${d}, 0, 0)`;
}

/**
 * The viewer's rotation and flip, as a 2x2 matrix [m00, m01, m10, m11] that 
 * maps OSD viewport coordinates into an axis-aligned, scaled copy of screen space.
 */
export const getViewportOrientation = (
  viewport: Pick<OpenSeadragon.Viewport, 'getFlip' | 'getRotation'>
): [number, number, number, number] => {
  const degrees = viewport.getRotation(true);

  // Like OSD, use exact values for multiples of 90°
  const quarter = ((degrees % 360) + 360) % 360 / 90;
  const rad = degrees * Math.PI / 180;

  const QUARTERS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  const [cos, sin] = Number.isInteger(quarter)
    ? QUARTERS[quarter]!
    : [Math.cos(rad), Math.sin(rad)];

  const f = viewport.getFlip() ? -1 : 1;

  // Flip (x -> -x) applied after OSD's rotation (clockwise in y-down screen space)
  return [f * cos, -f * sin, sin, cos];
}

export const getImageToViewportTransform = (
  tiledImage: Pick<TiledImageLike, 'getRotation' | 'imageToViewportCoordinates'>
): Matrix4 => {
  if (tiledImage.getRotation(true) !== 0)
    throw new Error('Rotated TiledImages are not supported');

  const origin = tiledImage.imageToViewportCoordinates(new OpenSeadragon.Point(0, 0), true);
  const unitX = tiledImage.imageToViewportCoordinates(new OpenSeadragon.Point(1, 0), true);
  const unitY = tiledImage.imageToViewportCoordinates(new OpenSeadragon.Point(0, 1), true);
  const scaleX = unitX.x - origin.x;
  const scaleY = unitY.y - origin.y;

  return new Matrix4([
    scaleX, 0, 0, 0,
    0, scaleY, 0, 0,
    0, 0, 1, 0,
    origin.x, origin.y, 0, 1
  ]);
}

/**
 * Converts client coordinates to viewer element pixels: the CSS layout pixels
 * that OSD's pixelFromPoint and pointFromPixel work in.
 *
 * Client coordinates and bounding rects are in visual pixels. These differ from
 * layout pixels when an ancestor of the viewer has a CSS transform, e.g. 
 * `transform: scale(...)` in a pan-zoom wrapper. This maps proportionally 
 * through the bounding rect: exact for ancestor scale and translate (but not 
 * rotation or skew), and identical to plain offsets without a transform.
 *
 * Note: deliberately not using getScreenCTM(), which ignores ancestor CSS 
 * transforms in some engines (Firefox, macOS system WebKit).
 */
export const getViewerElementPoint = (
  viewer: OpenSeadragon.Viewer,
  event: Pick<MouseEvent, 'clientX' | 'clientY'>
): OpenSeadragon.Point => {
  const el = viewer.container;
  const rect = el.getBoundingClientRect();

  const scaleX = rect.width > 0 && el.offsetWidth > 0 ? el.offsetWidth / rect.width : 1;
  const scaleY = rect.height > 0 && el.offsetHeight > 0 ? el.offsetHeight / rect.height : 1;

  return new OpenSeadragon.Point(
    (event.clientX - rect.left) * scaleX, 
    (event.clientY - rect.top) * scaleY
  );
}

/** 
 * Viewer element point for an OSD canvas event. Prefer this over event.position, 
 * which OSD computes in visual pixels (see getViewerElementPoint).
 */
export const getCanvasEventPoint = (
  viewer: OpenSeadragon.Viewer,
  event: { originalEvent: Event, position: OpenSeadragon.Point }
): OpenSeadragon.Point => {
  const original = event.originalEvent as Partial<MouseEvent>;
  return typeof original.clientX === 'number' && typeof original.clientY === 'number'
    ? getViewerElementPoint(viewer, original as MouseEvent)
    : event.position;
}

export const fitAnnotationBounds = (
  viewer: OpenSeadragon.Viewer,
  image: OpenSeadragon.TiledImage,
  bounds: Bounds,
  options: FitBoundsOptions = {},
  constrained = false
) => {
  const { minX, minY, maxX, maxY } = bounds;

  const width = maxX - minX;
  const height = maxY - minY;

  const padding = options.padding ?? 0;

  const [top, right, bottom, left] = Array.isArray(padding)
    ? padding : [padding, padding, padding, padding];
    
  // Padding is in viewer layout pixels (not visual pixels)
  const container = {
    width: viewer.container.clientWidth,
    height: viewer.container.clientHeight
  };

  if (!(container.width > 0 && container.height > 0))
    throw new Error('Cannot fit annotation: viewer has no size');

  const rect = image.imageToViewportRectangle(
    minX - left / container.width * width,
    minY - top / container.height * height,
    width * (1 + (left + right) / container.width),
    height * (1 + (top + bottom) / container.height)
  );

  if (width === 0 && height === 0) {
    viewer.viewport.panTo(rect.getCenter(), options.immediately);
    viewer.viewport.zoomTo(viewer.viewport.getMaxZoom(), undefined, options.immediately);
    if (constrained)
      viewer.viewport.applyConstraints(options.immediately);
  } else if (constrained) {
    viewer.viewport.fitBoundsWithConstraints(rect, options.immediately);
  } else {
    viewer.viewport.fitBounds(rect, options.immediately);
  }
}

export const convertShapeToImage = (
  shape: Shape,
  from: OpenSeadragon.TiledImage,
  to: OpenSeadragon.TiledImage
): Shape => {
  const convert = (x: number, y: number) => to.viewportToImageCoordinates(
    from.imageToViewportCoordinates(new OpenSeadragon.Point(x, y), true),
    true
  );
  const origin = convert(0, 0);
  const unitX = convert(1, 0);
  const scale = unitX.x - origin.x;
  if (!Number.isFinite(scale) || scale <= 0 ||
    !Number.isFinite(origin.x) || !Number.isFinite(origin.y))
    throw new Error('Cannot convert annotation between image coordinate systems');

  return transformShape(shape, [origin.x, origin.y], scale);
}
