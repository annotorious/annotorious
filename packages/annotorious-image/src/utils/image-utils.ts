export type AnnotatableImage = HTMLImageElement | HTMLCanvasElement;

export interface ImageSize {

  width: number;

  height: number;

}

const isAnnotatable = (el: unknown): el is AnnotatableImage =>
  el instanceof HTMLImageElement || el instanceof HTMLCanvasElement;

/**
 * Resolves the annotator's image argument to an IMG or CANVAS element. A
 * string argument is interpreted as an element ID.
 */
export const resolveImage = (image: string | AnnotatableImage): AnnotatableImage => {
  if (!image)
    throw new Error('Missing argument: image');

  const el = typeof image === 'string' ? document.getElementById(image) : image;

  if (!el)
    throw new Error(`No element with ID '${image}'`);

  if (!isAnnotatable(el))
    throw new Error('Image annotation requires an IMG or CANVAS element');

  if (!el.parentNode)
    throw new Error('Image element must be attached to the document');

  return el;
}

/**
 * The image coordinate space: natural size for images, pixel size for
 * canvases. If an image hasn't loaded yet, this falls back to the element's
 * width and height. (The annotation layer will update once it has loaded.)
 */
export const getImageSize = (image: AnnotatableImage): ImageSize => {
  if (image instanceof HTMLImageElement && image.naturalWidth > 0 && image.naturalHeight > 0)
    return { width: image.naturalWidth, height: image.naturalHeight };

  return { width: image.width, height: image.height };
}

/**
 * Wraps the image in a relatively positioned container element, which
 * will also hold the annotation layer. Returns the container, and an
 * unwrap function that moves the image back to its original position,
 * restores its style, and removes the container.
 */
export const wrapImage = (image: AnnotatableImage) => {
  const container = document.createElement('div');
  container.className = 'a9s-annotator';

  // Essential layout as inline styles, so that the layer stays aligned
  // with the image even if the stylesheet isn't loaded.
  container.style.position = 'relative';
  container.style.display = 'inline-block';

  // The wrapper would have unwanted margin at the bottom otherwise
  const { display } = image.style;
  image.style.display = 'block';

  image.parentNode!.insertBefore(container, image);
  container.appendChild(image);

  const unwrap = () => {
    image.style.display = display;

    if (container.parentNode)
      container.parentNode.insertBefore(image, container);

    container.remove();
  }

  return { container, unwrap };
}
