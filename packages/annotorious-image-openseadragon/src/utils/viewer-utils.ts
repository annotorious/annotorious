import OpenSeadragon from 'openseadragon';
import { Matrix4 } from '@math.gl/core';
import type { Bounds, Shape } from '@annotorious/core-image';
import { transformShape } from './shape-utils';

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
    viewport: Pick<OpenSeadragon.Viewport, 'pixelFromPoint' | 'pointFromPixel'>
  }

};

export interface ImageScreenLayout {

  left: number;

  top: number;

  width: number;

  height: number;

  scale: number;

}

export interface FitBoundsOptions {

  immediately?: boolean;

  padding?: number | [number, number, number, number];

}

export const imageToScreenPoint = (
  tiledImage: TiledImageLike,
  x: number,
  y: number
): OpenSeadragon.Point => {
  const viewportPoint = tiledImage.imageToViewportCoordinates(
    new OpenSeadragon.Point(x, y),
    true
  );
  return tiledImage.viewer.viewport.pixelFromPoint(viewportPoint, true);
}

export const screenToImagePoint = (
  tiledImage: TiledImageLike,
  x: number,
  y: number
): OpenSeadragon.Point => {
  const viewportPoint = tiledImage.viewer.viewport.pointFromPixel(
    new OpenSeadragon.Point(x, y),
    true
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
  const scaleX = unitX.x - origin.x;
  const scaleY = unitY.y - origin.y;

  return {
    left: origin.x,
    top: origin.y,
    width: size.x * scaleX,
    height: size.y * scaleY,
    scale: Math.abs(scaleX)
  };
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

export const getViewerElementPoint = (
  viewer: OpenSeadragon.Viewer,
  event: PointerEvent
): OpenSeadragon.Point => {
  const rect = viewer.container.getBoundingClientRect();
  return new OpenSeadragon.Point(event.clientX - rect.left, event.clientY - rect.top);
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
    
  const container = viewer.container.getBoundingClientRect();
  if (container.width <= 0 || container.height <= 0)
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
