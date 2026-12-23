import type { Transform } from '@annotorious/core-image';
import type { ImageSize } from './image-utils';

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/**
 * Converts client coordinates (e.g. from a PointerEvent) to image pixel
 * coordinates, by mapping proportionally through the annotation layer's
 * bounding rect.
 *
 * This is exact for ancestor CSS scale and translate transforms (such as
 * those applied by pan-zoom wrappers). Deliberately doesn't use
 * getScreenCTM(): browsers disagree on whether CSS transforms on HTML
 * ancestors are reflected in the CTM (e.g. WebKit bug 209220).
 */
export const clientToImagePoint = (
  layer: Element,
  size: ImageSize,
  event: Pick<MouseEvent, 'clientX' | 'clientY'>,
  clampToImage = false
): [number, number] => {
  const { left, top, width, height } = layer.getBoundingClientRect();

  const x = width > 0 ? (event.clientX - left) / width * size.width : 0;
  const y = height > 0 ? (event.clientY - top) / height * size.height : 0;

  return clampToImage
    ? [clamp(x, size.width), clamp(y, size.height)]
    : [x, y];
}

/**
 * Creates the pointer Transform for tools and editors. Drawing tools should
 * use clampToImage = true, so that shapes can't be drawn outside the image.
 * Editors should not: handles may sit outside the image (e.g. the rectangle
 * rotation handle), and clamping would make them jump when grabbed.
 */
export const createPointerTransform = (
  layer: () => Element | undefined,
  size: () => ImageSize,
  clampToImage: boolean
): Transform => ({
  toImageCoordinates: (event: PointerEvent) => {
    const el = layer();
    return el ? clientToImagePoint(el, size(), event, clampToImage) : [0, 0];
  }
});
