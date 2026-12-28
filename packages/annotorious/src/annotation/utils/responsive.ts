import { writable } from 'svelte/store';

const setSize = (image: HTMLImageElement | HTMLCanvasElement, svg: SVGElement, onUpdate?: () => void) => {
  const { naturalWidth, naturalHeight } = (image as HTMLImageElement);

  const updateViewBox = (width: number, height: number) =>
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

  if (!naturalWidth && !naturalHeight) {
    // Might be because a) the image has not loaded yet, or b) because it's not 
    // an image element (but maybe a CANVAS etc.)! Allow for both possibilities.
    const { width, height } = image;

    updateViewBox(width, height);

    const onLoad = (event: Event) => {
      const img = event.target as HTMLImageElement;
      updateViewBox(img.naturalWidth, img.naturalHeight);
      onUpdate?.();
    };

    image.addEventListener('load', onLoad);

    return () => image.removeEventListener('load', onLoad);
  } else {
    updateViewBox(naturalWidth, naturalHeight);
  }

}

export const enableResponsive = (image: HTMLImageElement | HTMLCanvasElement, svg: SVGSVGElement) => {

  const { subscribe, set } = writable(1);

  const updateScale = () => {
    const svgBounds = svg.getBoundingClientRect();

    const { width, height } = svg.viewBox.baseVal;

    const scale = Math.max(
      svgBounds.width / width,
      svgBounds.height / height
    );

    set(scale);
  };

  const removeLoadListener = setSize(image, svg, updateScale);

  let resizeObserver: ResizeObserver;

  if (window.ResizeObserver) {
    resizeObserver = new ResizeObserver(updateScale);

    resizeObserver.observe(svg.parentElement!);
  }

  const destroy = () => {
    if (resizeObserver)
      resizeObserver.disconnect();

    removeLoadListener?.();
  }

  return { destroy, subscribe };

}
