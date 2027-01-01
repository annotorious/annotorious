// @vitest-environment jsdom
import { act, StrictMode, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Annotorious, useAnnotator, type User } from '../../src';
import {
  ImageAnnotationLayer,
  ImagePopup,
  type ImageAnnotation,
  type ImageAnnotator
} from '../../src/image';
import { render } from '../fixtures';

/**
 * These tests use the real image annotator, because it moves the
 * image to a different place in the DOM, behind React's back.
 */

const annotation = (id: string): ImageAnnotation => ({
  id,
  bodies: [],
  target: {
    selector: {
      type: 'RECTANGLE',
      geometry: { x: 10, y: 10, w: 20, h: 20, bounds: { minX: 10, minY: 10, maxX: 30, maxY: 30 } }
    }
  }
});

let anno: ImageAnnotator | undefined;

const Probe = () => {
  anno = useAnnotator<ImageAnnotator>();
  return null;
}

const setup = (ui: ReactNode) => {
  const wrap = (ui: ReactNode) => <Annotorious><Probe /><main>{ui}</main></Annotorious>;

  const { container, rerender, unmount } = render(wrap(ui));

  return {
    container,
    layers: () => container.querySelectorAll('svg.a9s-annotationlayer'),
    rerender: (ui: ReactNode) => rerender(wrap(ui)),
    unmount
  };
}

/** jsdom has no layout: gives images a size, so that popups can find their position **/
const mockLayout = () => {
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(100);
  vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
}

afterEach(() => { vi.restoreAllMocks(); });

describe('<ImageAnnotationLayer>', () => {

  it('creates an annotator on the image, and destroys it on unmount', () => {
    const { container, layers, rerender } = setup(<ImageAnnotationLayer><img alt="" /></ImageAnnotationLayer>);

    expect(anno?.element.contains(container.querySelector('img'))).toBe(true);
    expect(layers()).toHaveLength(1);

    const destroy = vi.spyOn(anno!, 'destroy');

    rerender(null);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(anno).toBeUndefined();
    expect(container.querySelector('main')?.innerHTML).toBe('');
  });

  it('creates exactly one annotation layer in strict mode', () => {
    const { layers, unmount } = setup(
      <StrictMode><ImageAnnotationLayer><img alt="" /></ImageAnnotationLayer></StrictMode>
    );

    expect(layers()).toHaveLength(1);
    expect(unmount).not.toThrow();
  });

  it('supports canvas elements, and components that render an image', () => {
    const Photo = () => <figure><img alt="" /></figure>;

    const { container, rerender } = setup(<ImageAnnotationLayer key="1"><canvas /></ImageAnnotationLayer>);
    expect(container.querySelector('.a9s-annotator > canvas')).not.toBeNull();

    rerender(<ImageAnnotationLayer key="2"><Photo /></ImageAnnotationLayer>);
    expect(container.querySelector('figure > .a9s-annotator > img')).not.toBeNull();
  });

  it('throws if there is no image', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => setup(<ImageAnnotationLayer><p /></ImageAnnotationLayer>))
      .toThrow('requires an <img> or <canvas>');
  });

  it('lets React change the elements around the image', () => {
    const layer = <ImageAnnotationLayer key="layer"><img alt="" /></ImageAnnotationLayer>;

    const { container, rerender } = setup(layer);
    const initial = anno;

    rerender([<p key="before">before</p>, layer, <p key="after">after</p>]);
    expect(container.querySelector('main')?.textContent).toBe('beforeafter');
    expect(container.querySelector('p + div img')).not.toBeNull();

    rerender([layer, <p key="before">before</p>]);
    expect(container.querySelector('main')?.lastElementChild?.tagName).toBe('P');
    expect(anno).toBe(initial);
  });

  it('keeps the ref and load handler of the image', () => {
    const ref = vi.fn();
    const onLoad = vi.fn();

    const { container } = setup(<ImageAnnotationLayer><img alt="" ref={ref} onLoad={onLoad} /></ImageAnnotationLayer>);

    const img = container.querySelector('img')!;
    expect(ref).toHaveBeenCalledWith(img);

    act(() => { img.dispatchEvent(new Event('load')) });
    expect(onLoad).toHaveBeenCalledTimes(1);
  });

  it('keeps the annotator if the image source changes, but not if the image key changes', () => {
    const ui = (src: string, key: string) => (
      <ImageAnnotationLayer defaultAnnotations={[annotation('a')]}>
        <img alt="" key={key} src={src} />
      </ImageAnnotationLayer>
    );

    const { container, layers, rerender } = setup(ui('a.jpg', '1'));
    const initial = anno!;
    act(() => initial.addAnnotation(annotation('b')));

    rerender(ui('b.jpg', '1'));
    expect(anno).toBe(initial);
    expect(anno?.getAnnotations()).toHaveLength(2);

    rerender(ui('c.jpg', '2'));
    expect(anno).not.toBe(initial);
    expect(anno?.getAnnotations().map(a => a.id)).toEqual(['a']);
    expect(layers()).toHaveLength(1);
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });

  it('applies the defaults of the image annotator, and prop changes', () => {
    const { rerender } = setup(<ImageAnnotationLayer><img alt="" /></ImageAnnotationLayer>);
    expect(anno?.isDrawingEnabled()).toBe(true);
    expect(anno?.getDrawingTool()).toBe('rectangle');

    const setDrawingMode = vi.spyOn(anno!, 'setDrawingMode');

    rerender(
      <ImageAnnotationLayer drawingEnabled={false} drawingMode="click" tool="polygon" user={{ id: 'me' }}>
        <img alt="" />
      </ImageAnnotationLayer>
    );
    expect(anno?.isDrawingEnabled()).toBe(false);
    expect(anno?.getDrawingTool()).toBe('polygon');
    expect(anno?.getUser()).toEqual({ id: 'me' });
    expect(setDrawingMode).toHaveBeenLastCalledWith('click');

    rerender(<ImageAnnotationLayer><img alt="" /></ImageAnnotationLayer>);
    expect(anno?.isDrawingEnabled()).toBe(true);
    expect(anno?.getDrawingTool()).toBe('rectangle');
    expect(setDrawingMode).toHaveBeenLastCalledWith('drag');
  });

  it('replaces the user with an anonymous guest if the user prop is removed', () => {
    const ui = (user?: User) => (
      <ImageAnnotationLayer user={user}><img alt="" /></ImageAnnotationLayer>
    );

    const { rerender } = setup(ui({ id: 'me', name: 'Me' }));
    expect(anno?.getUser()).toEqual({ id: 'me', name: 'Me' });

    rerender(ui());
    const guest = anno?.getUser();
    expect(guest).toEqual({ id: expect.any(String) });
    expect(guest?.id).not.toBe('me');

    // Keeps the same guest on re-render
    rerender(ui());
    expect(anno?.getUser()).toBe(guest);

    rerender(ui({ id: 'you' }));
    expect(anno?.getUser()).toEqual({ id: 'you' });
  });

  it('adds the container class names next to its own', () => {
    const ui = (containerClassName?: string) => (
      <ImageAnnotationLayer {...(containerClassName ? { containerClassName } : {})}><img alt="" /></ImageAnnotationLayer>
    );

    const { rerender } = setup(ui('one two'));
    expect([...anno!.element.classList]).toEqual(['a9s-annotator', 'one', 'two']);

    rerender(ui('two'));
    expect([...anno!.element.classList]).toEqual(['a9s-annotator', 'two']);

    rerender(ui());
    expect([...anno!.element.classList]).toEqual(['a9s-annotator']);
  });

  it('mirrors controlled annotations', () => {
    const ui = (annotations: ImageAnnotation[]) => (
      <ImageAnnotationLayer annotations={annotations}><img alt="" /></ImageAnnotationLayer>
    );

    const { rerender } = setup(ui([annotation('a')]));
    expect(anno?.getAnnotations().map(a => a.id)).toEqual(['a']);

    rerender(ui([annotation('b'), annotation('c')]));
    expect(anno?.getAnnotations().map(a => a.id)).toEqual(['b', 'c']);
  });

  // Regression test: destroying the annotator used to remove the popup, and React crashed
  it('unmounts cleanly while a popup is open', async () => {
    mockLayout();

    const ui = (key: string) => (
      <>
        <ImageAnnotationLayer key={key} defaultAnnotations={[annotation('a')]}><img alt="" /></ImageAnnotationLayer>
        <ImagePopup popup={({ annotation }) => <b>{annotation.id}</b>} />
      </>
    );

    const { container, rerender, unmount } = setup(ui('1'));

    const openPopup = async () => {
      await act(async () => anno!.setSelected('a'));
      expect(container.querySelector('.a9s-annotator .a9s-popup')?.textContent).toBe('a');
    }

    await openPopup();

    rerender(ui('2'));
    expect(container.querySelector('.a9s-popup')).toBeNull();

    await openPopup();
    expect(unmount).not.toThrow();
  });

});
