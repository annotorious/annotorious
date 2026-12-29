import { createEffect, createMemo, createSignal, type Accessor } from 'solid-js';
import { getImageSize, type AnnotatableImage, type ImageSize } from '../utils';

const sameSize = (a: ImageSize, b: ImageSize) =>
  a.width === b.width && a.height === b.height;

/**
 * Tracks the image coordinate space (`size`), and the `scale` of the image
 * on screen, i.e. screen pixels per image pixel. Both update when the image
 * (re-)loads, and when the layer is resized.
 */
export const createImageLayout = (
  image: AnnotatableImage,
  layer: Accessor<Element | undefined>
) => {
  const [size, setSize] = createSignal<ImageSize>(getImageSize(image),
    { equals: sameSize, ownedWrite: true });

  const [rendered, setRendered] = createSignal<ImageSize>({ width: 0, height: 0 },
    { equals: sameSize, ownedWrite: true });

  createEffect(layer, el => {
    if (!el) return;

    const update = () => {
      // Canvas pixel size may change without an event: re-read on resize, too
      setSize(getImageSize(image));

      const { width, height } = el.getBoundingClientRect();
      setRendered({ width, height });
    }

    update();

    image.addEventListener('load', update);

    const observer = typeof ResizeObserver === 'undefined'
      ? undefined : new ResizeObserver(update);

    observer?.observe(el);

    return () => {
      image.removeEventListener('load', update);
      observer?.disconnect();
    }
  });

  const scale = createMemo(() => {
    const { width, height } = size();
    const r = rendered();

    if (!(width > 0 && height > 0 && r.width > 0 && r.height > 0))
      return 1;

    return Math.max(r.width / width, r.height / height);
  });

  return { size, scale };
}
