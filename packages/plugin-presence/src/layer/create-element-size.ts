import { createEffect, createSignal, type Accessor } from 'solid-js';
import type { Size } from './place-flag';

const isSameSize = (a: Size, b: Size) => a.width === b.width && a.height === b.height;

/** Layout size of an element in CSS pixels, without CSS transforms **/
export const createElementSize = (element: Accessor<HTMLElement | undefined>): Accessor<Size> => {
  const [size, setSize] = createSignal<Size>({ width: 0, height: 0 }, { equals: isSameSize, ownedWrite: true });

  createEffect(element, el => {
    if (!el) return;

    const update = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
    update();

    const observer = typeof ResizeObserver === 'undefined'
      ? undefined : new ResizeObserver(update);

    observer?.observe(el);

    return () => observer?.disconnect();
  });

  return size;
}
