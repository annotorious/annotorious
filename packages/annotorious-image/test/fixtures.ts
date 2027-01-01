import { flush } from 'solid-js';
import { vi } from 'vitest';
import type { Annotation } from '@annotorious/core';
import type { AnnotoriousImageOpts, ImageAnnotation, Shape } from '@annotorious/core-image';
import { createImageAnnotator, type ImageAnnotator } from '../src';

/** The test image: 640 x 400, rendered at 50% scale, at the client origin **/
export const IMAGE_SIZE = { width: 640, height: 400 };

export const SCALE = 0.5;

export const rect = (x: number, y: number, w: number, h: number): Shape => ({
  type: 'RECTANGLE',
  geometry: { x, y, w, h, bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } }
});

export const point = (x: number, y: number): Shape => ({
  type: 'POINT',
  geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
});

export const annotation = (id: string, selector: Shape, extra: Partial<ImageAnnotation['target']> = {}): ImageAnnotation => ({
  id,
  bodies: [],
  target: { selector, ...extra }
});

export const ALL_SHAPES: ImageAnnotation[] = [
  annotation('rect', {
    type: 'RECTANGLE',
    geometry: { x: 10, y: 10, w: 100, h: 50, rot: Math.PI / 4, bounds: { minX: 0, minY: 0, maxX: 120, maxY: 70 } }
  }),
  annotation('polygon', {
    type: 'POLYGON',
    geometry: { points: [[200, 10], [260, 10], [230, 60]], bounds: { minX: 200, minY: 10, maxX: 260, maxY: 60 } }
  }),
  annotation('point', point(300, 300)),
  annotation('ellipse', {
    type: 'ELLIPSE',
    geometry: { cx: 400, cy: 100, rx: 30, ry: 20, bounds: { minX: 370, minY: 80, maxX: 430, maxY: 120 } }
  }),
  annotation('multipolygon', {
    type: 'MULTIPOLYGON',
    geometry: {
      polygons: [{
        rings: [{ points: [[10, 200], [100, 200], [100, 290], [10, 290]] }, { points: [[40, 230], [60, 230], [60, 250]] }],
        bounds: { minX: 10, minY: 200, maxX: 100, maxY: 290 }
      }, {
        rings: [{ points: [[120, 200], [150, 200], [150, 230]] }],
        bounds: { minX: 120, minY: 200, maxX: 150, maxY: 230 }
      }],
      bounds: { minX: 10, minY: 200, maxX: 150, maxY: 290 }
    }
  }),
  annotation('polyline', {
    type: 'POLYLINE',
    geometry: {
      points: [{ type: 'CORNER', point: [500, 300] }, { type: 'CORNER', point: [550, 350] }, { type: 'CORNER', point: [600, 300] }],
      bounds: { minX: 500, minY: 300, maxX: 600, maxY: 350 }
    }
  })
];

const active = new Set<ImageAnnotator<any, any>>();

/** Destroys all annotators created through `setup` **/
export const teardown = () => {
  active.forEach(anno => anno.destroy());
  active.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
}

/** Waits for lifecycle events, which are emitted asynchronously **/
export const tick = () => new Promise(resolve => setTimeout(resolve, 10));

interface SetupOptions {

  /** Set to false to create the annotator before the image has loaded **/
  loaded?: boolean;

}

export const setup = <I extends Annotation = ImageAnnotation, E = I>(
  opts: AnnotoriousImageOpts<I, E> = {},
  { loaded = true }: SetupOptions = {}
) => {
  document.body.innerHTML = '<main><p>before</p><img id="image" alt="test"><p>after</p></main>';

  const img = document.getElementById('image') as HTMLImageElement;

  const setNaturalSize = ({ width, height }: typeof IMAGE_SIZE) => {
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  }

  if (loaded) setNaturalSize(IMAGE_SIZE);

  vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: IMAGE_SIZE.width * SCALE, bottom: IMAGE_SIZE.height * SCALE,
    width: IMAGE_SIZE.width * SCALE, height: IMAGE_SIZE.height * SCALE, toJSON: () => ({})
  });

  const anno = createImageAnnotator<I, E>(img, opts);
  active.add(anno);
  flush();

  const svg = anno.element.querySelector('svg.a9s-annotationlayer') as SVGSVGElement;

  /** Simulates the image (re-)loading with the given natural size **/
  const load = (size = IMAGE_SIZE) => {
    setNaturalSize(size);
    img.dispatchEvent(new Event('load'));
    flush();
  }

  /** Dispatches a pointer event at the given image coordinates **/
  const pointer = (
    type: string,
    [x, y]: [number, number],
    init: PointerEventInit & { target?: Element } = {}
  ) => {
    const { target = svg, ...rest } = init;
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x * SCALE,
      clientY: y * SCALE,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerdown' ? 1 : 0,
      ...rest
    });

    target.dispatchEvent(event);
    flush();
    return event;
  }

  const click = (xy: [number, number], init: PointerEventInit & { target?: Element } = {}) => {
    pointer('pointerdown', xy, init);
    pointer('pointerup', xy, init);
  }

  const drag = (from: [number, number], to: [number, number], init: PointerEventInit & { target?: Element } = {}) => {
    pointer('pointerdown', from, init);
    pointer('pointermove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], { ...init, buttons: 1 });
    pointer('pointermove', to, { ...init, buttons: 1 });
    pointer('pointerup', to, init);
  }

  const key = (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    svg.dispatchEvent(event);
    flush();
    return event;
  }

  const shapes = () => [...svg.querySelectorAll('.a9s-annotations > .a9s-annotation')] as SVGGElement[];

  const shape = (id: string) => svg.querySelector(`.a9s-annotations [data-id="${id}"]`) as SVGGElement | null;

  const editors = () => [...svg.querySelectorAll('.a9s-editor')];

  return { anno, img, svg, load, pointer, click, drag, key, shapes, shape, editors };
}
