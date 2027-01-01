import { afterEach, describe, expect, it, vi } from 'vitest';
import { flush } from 'solid-js';
import type { Annotation } from '@annotorious/core';
import { Origin, UserSelectAction, W3CImageFormat, type ImageAnnotation, type RectangleGeometry, type Shape, type W3CImageAnnotation } from '../src';
import { ALL_SHAPES, annotation, point, rect, SCALE, setup, teardown, tick } from './fixtures';

afterEach(teardown);

/** A large rectangle, with a small rectangle inside, and one far away **/
const A = annotation('a', rect(100, 100, 200, 100));
const B = annotation('b', rect(150, 120, 50, 50));
const C = annotation('c', rect(400, 250, 100, 100));

const geometry = (anno: { getAnnotationById(id: string): any }, id: string) =>
  anno.getAnnotationById(id)!.target.selector.geometry as RectangleGeometry;

describe('createImageAnnotator', () => {

  describe('setup and teardown', () => {

    it('wraps the image in a container with the annotation layer', () => {
      const { anno, img, svg } = setup();

      expect(img.parentElement).toBe(anno.element);
      expect(anno.element.classList.contains('a9s-annotator')).toBe(true);
      expect(anno.element.previousElementSibling?.textContent).toBe('before');
      expect(anno.element.nextElementSibling?.textContent).toBe('after');

      expect(svg.getAttribute('viewBox')).toBe('0 0 640 400');
      expect(svg.getAttribute('tabindex')).toBe('0');
    });

    it('restores the original DOM on destroy', () => {
      const { anno, img } = setup();
      const main = document.querySelector('main')!;

      anno.destroy();

      expect(main.children).toHaveLength(3);
      expect(main.children[1]).toBe(img);
      expect(main.querySelector('.a9s-annotator')).toBeNull();
      expect(() => anno.destroy()).not.toThrow();
    });

    // Regression test: React crashes if elements it has rendered into the container disappear
    it('leaves elements added by the host app in the container on destroy', () => {
      const { anno, svg } = setup();

      const popup = document.createElement('div');
      anno.element.appendChild(popup);

      anno.destroy();

      expect(popup.parentElement).toBe(anno.element);
      expect(svg.isConnected).toBe(false);
      expect(anno.element.querySelector('svg')).toBeNull();
    });

    it('stops tracking annotation bounds on destroy', () => {
      const { anno } = setup();
      anno.setAnnotations([A]);

      const onChange = vi.fn();
      anno.observeAnnotationClientBounds('a', onChange);
      expect(onChange).toHaveBeenCalledTimes(1);

      anno.destroy();
      vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 400));
      window.dispatchEvent(new Event('resize'));
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('reads and writes annotations through a format adapter', async () => {
      const { anno, click, shape } = setup({ adapter: W3CImageFormat('https://example.com/image.jpg') });

      const onClick = vi.fn();
      anno.on('clickAnnotation', onClick);

      const w3c: W3CImageAnnotation = {
        '@context': 'http://www.w3.org/ns/anno.jsonld',
        id: 'w3c-1',
        type: 'Annotation',
        body: [],
        target: {
          source: 'https://example.com/image.jpg',
          selector: {
            type: 'FragmentSelector',
            conformsTo: 'http://www.w3.org/TR/media-frags/',
            value: 'xywh=pixel:100,100,200,100'
          }
        }
      };

      anno.setAnnotations([w3c]);
      flush();

      expect(shape('w3c-1')).not.toBeNull();

      click([150, 150]);

      expect(anno.getSelected().map(a => a.id)).toEqual(['w3c-1']);
      expect(anno.getAnnotations()[0]).toMatchObject({ id: 'w3c-1', type: 'Annotation' });

      await tick();
      expect(onClick.mock.calls[0]![0]).toMatchObject({ id: 'w3c-1', type: 'Annotation' });
    });

    it('emits lifecycle events in the format of the adapter', async () => {
      const { anno, drag } = setup({ adapter: W3CImageFormat('https://example.com/image.jpg') });

      const onCreate = vi.fn();
      anno.on('createAnnotation', onCreate);

      drag([100, 100], [300, 200]);
      await tick();

      expect(onCreate).toHaveBeenCalledOnce();
      expect(onCreate.mock.calls[0]![0]).toMatchObject({
        type: 'Annotation',
        target: {
          source: 'https://example.com/image.jpg',
          selector: { type: 'FragmentSelector' }
        }
      });
    });

    it('updates the coordinate space when the image loads', () => {
      const { load, svg } = setup();

      load({ width: 1280, height: 800 });

      expect(svg.getAttribute('viewBox')).toBe('0 0 1280 800');
    });

    // Regression test: in v3, handles had zero radius if the image was resized
    // before it had loaded, because loading didn't update the scale (#602)
    it('sizes editor handles correctly if the image loads after init', () => {
      let onResize!: () => void;

      vi.stubGlobal('ResizeObserver', class {
        constructor(callback: () => void) { onResize = callback; }
        observe() {}
        disconnect() {}
      });

      const { anno, load, svg } = setup({}, { loaded: false });

      const handleRadii = () => [...svg.querySelectorAll('.a9s-handle-dot')]
        .map(handle => Number(handle.getAttribute('r')));

      anno.setAnnotations([A]);
      anno.setSelected('a');

      // Browsers may lay out the image before it has loaded...
      onResize();
      flush();

      expect(svg.getAttribute('viewBox')).toBe('0 0 0 0');

      const before = handleRadii();
      expect(before.length).toBeGreaterThan(0);
      expect(before.every(r => r > 0 && Number.isFinite(r))).toBe(true);

      // ...in which case there is no further resize after loading
      load();

      expect(svg.getAttribute('viewBox')).toBe('0 0 640 400');
      expect(handleRadii()).toEqual(before.map(r => r / SCALE));
    });

  });

  describe('rendering', () => {

    it('renders all shape types', () => {
      const { anno, shape, shapes } = setup();

      anno.setAnnotations(ALL_SHAPES);
      flush();

      expect(shapes()).toHaveLength(ALL_SHAPES.length);

      const rect = shape('rect')!.querySelector('rect.a9s-inner')!;
      expect(rect.getAttribute('transform')).toBe('rotate(45 60 35)');
      expect(rect.getAttribute('width')).toBe('100');

      expect(shape('polygon')!.querySelector('polygon.a9s-inner')!.getAttribute('points'))
        .toBe('200,10 260,10 230,60');

      // Point radius is constant on screen: 4px at 50% scale
      expect(shape('point')!.querySelector('circle.a9s-inner')!.getAttribute('r')).toBe('8');

      expect(shape('ellipse')!.querySelector('ellipse.a9s-inner')!.getAttribute('rx')).toBe('30');

      const paths = shape('multipolygon')!.querySelectorAll('path.a9s-inner');
      expect(paths).toHaveLength(2);
      expect(paths[0]!.getAttribute('fill-rule')).toBe('evenodd');

      expect(shape('polyline')!.querySelector('path.a9s-inner')!.classList.contains('open')).toBe(true);
    });

    it('updates and removes shapes', () => {
      const { anno, shape, shapes } = setup();

      anno.setAnnotations([A, B]);
      flush();

      anno.updateAnnotation({ ...A, target: { ...A.target, selector: rect(10, 20, 30, 40) } });
      anno.removeAnnotation('b');
      flush();

      expect(shapes()).toHaveLength(1);
      expect(shape('a')!.querySelector('rect.a9s-inner')!.getAttribute('x')).toBe('10');
    });

    it('applies a style', () => {
      const { anno, shape } = setup();

      anno.setAnnotations([A, B]);
      anno.setStyle(a => a.id === 'a' ? { fill: '#ff0000', fillOpacity: 0.5 } : undefined);
      flush();

      const outer = shape('a')!.querySelector('.a9s-outer')!;
      const inner = shape('a')!.querySelector('.a9s-inner')!;
      expect(outer.getAttribute('style')).toContain('display');
      expect(inner.getAttribute('style')).toContain('fill');

      anno.setStyle(undefined);
      flush();

      expect(shape('a')!.querySelector('.a9s-inner')!.getAttribute('style')).toBeNull();
    });

    it('applies a filter', () => {
      const { anno, click, shape } = setup();

      anno.setAnnotations([A, B]);
      anno.setFilter(a => a.id !== 'a');
      flush();

      expect(shape('a')).toBeNull();
      expect(shape('b')).not.toBeNull();

      // Filtered annotations are not clickable either
      click([120, 110]);
      expect(anno.getSelected()).toHaveLength(0);
    });

    it('stores custom annotation types, but does not display them', async () => {
      interface Link extends Annotation<{ from: string, to: string }> { motivation: 'linking' }

      const link: Link = { id: 'link', bodies: [], motivation: 'linking', target: { selector: { from: 'a', to: 'b' } } };

      const style = vi.fn(() => ({ fill: '#ff0000' as const }));
      const { anno, editors, shapes } = setup<ImageAnnotation | Link>({ style });

      const onDelete = vi.fn();
      anno.on('deleteAnnotation', onDelete);

      anno.setAnnotations([A, link]);
      anno.setSelected('link');
      anno.state.hover.set('link');
      flush();

      expect(anno.getAnnotations().map(a => a.id)).toEqual(['a', 'link']);
      expect(anno.getSelected().map(a => a.id)).toEqual(['link']);
      expect(shapes()).toHaveLength(1);
      expect(editors()).toHaveLength(0);

      // Host apps don't need to expect custom annotations in their style function
      expect(style).toHaveBeenCalled();
      expect(style).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'link' }), expect.anything());

      anno.updateAnnotation({ ...link, target: { selector: { from: 'a', to: 'c' } } });
      expect(anno.getAnnotationById('link')!.target.selector).toEqual({ from: 'a', to: 'c' });

      anno.removeAnnotation('link');
      await tick();
      expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ motivation: 'linking' }));
    });

    it('hides and shows the layer', () => {
      const { anno, svg } = setup();

      anno.setVisible(false);
      flush();
      expect(svg.classList.contains('hidden')).toBe(true);

      anno.setVisible(true);
      flush();
      expect(svg.classList.contains('hidden')).toBe(false);
    });

    it('renders drafts from other sources', () => {
      const { anno, svg } = setup();

      const draft = anno.store.startDraft({ target: { selector: rect(10, 10, 50, 50) } }, Origin.REMOTE);
      flush();

      expect(svg.querySelectorAll('.a9s-drafts .a9s-draft')).toHaveLength(1);

      anno.store.cancelDraft(draft.draftId, Origin.REMOTE);
      flush();

      expect(svg.querySelectorAll('.a9s-drafts .a9s-draft')).toHaveLength(0);
    });

  });

  describe('hover', () => {

    it('highlights the hovered annotation', async () => {
      const { anno, pointer, shape, svg } = setup();

      const onEnter = vi.fn();
      const onLeave = vi.fn();
      anno.on('mouseEnterAnnotation', onEnter);
      anno.on('mouseLeaveAnnotation', onLeave);

      anno.setAnnotations([A, B]);
      flush();

      pointer('pointermove', [120, 110]);

      expect(shape('a')!.classList.contains('hovered')).toBe(true);
      expect(svg.classList.contains('hover')).toBe(true);

      // Smallest annotation wins
      pointer('pointermove', [170, 140]);

      expect(shape('a')!.classList.contains('hovered')).toBe(false);
      expect(shape('b')!.classList.contains('hovered')).toBe(true);

      pointer('pointerleave', [170, 140]);

      expect(shape('b')!.classList.contains('hovered')).toBe(false);
      expect(svg.classList.contains('hover')).toBe(false);

      await tick();

      expect(onEnter.mock.calls.map(([a]) => a.id)).toEqual(['a', 'b']);
      expect(onLeave.mock.calls.map(([a]) => a.id)).toEqual(['a', 'b']);
    });

    it('hit-tests all shape types', () => {
      const { anno, pointer, shape } = setup();

      anno.setAnnotations(ALL_SHAPES);
      flush();

      // A point inside each shape
      const inside: Record<string, [number, number]> = {
        rect: [60, 35],
        polygon: [230, 25],
        point: [300, 300],
        ellipse: [400, 100],
        multipolygon: [20, 270],
        polyline: [550, 340]
      };

      const missed = Object.entries(inside).filter(([id, xy]) => {
        pointer('pointermove', xy);
        return !shape(id)!.classList.contains('hovered');
      }).map(([id]) => id);

      expect(missed).toEqual([]);
    });

    it('hit-tests points with a tolerance', () => {
      const { anno, pointer, shape } = setup();

      anno.setAnnotations([annotation('p', point(300, 300))]);
      flush();

      // 4 screen pixels = 8 image pixels at 50% scale
      pointer('pointermove', [306, 300]);
      expect(shape('p')!.classList.contains('hovered')).toBe(true);

      pointer('pointermove', [320, 300]);
      expect(shape('p')!.classList.contains('hovered')).toBe(false);
    });

  });

  describe('selection', () => {

    it('selects the clicked annotation and opens the editor', async () => {
      const { anno, click, editors, shape, svg } = setup();

      const onClick = vi.fn();
      const onSelect = vi.fn();
      anno.on('clickAnnotation', onClick);
      anno.on('selectionChanged', onSelect);

      anno.setAnnotations([A, B]);
      flush();

      click([120, 110]);

      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);
      expect(editors()).toHaveLength(1);
      expect(svg.classList.contains('editing')).toBe(true);

      // The editor renders the annotation instead of the layer
      expect(shape('a')).toBeNull();

      await tick();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.calls[0]![0].id).toBe('a');
      expect(onClick.mock.calls[0]![1]).toBeInstanceOf(PointerEvent);
      expect(onSelect).toHaveBeenCalled();
    });

    it('selects the smallest annotation under the pointer', () => {
      const { anno, click } = setup();

      anno.setAnnotations([A, B]);
      flush();

      click([170, 140]);
      expect(anno.getSelected().map(a => a.id)).toEqual(['b']);
    });

    it('clears the selection on a click on empty space', () => {
      const { anno, click, editors, shape } = setup();

      anno.setAnnotations([A, B]);
      flush();

      click([120, 110]);
      click([500, 50]);

      expect(anno.getSelected()).toHaveLength(0);
      expect(editors()).toHaveLength(0);
      expect(shape('a')).not.toBeNull();
    });

    it('does not select on a drag', () => {
      const { anno, drag } = setup({ drawingEnabled: false });

      anno.setAnnotations([A]);
      flush();

      drag([120, 110], [160, 150]);
      expect(anno.getSelected()).toHaveLength(0);
    });

    it('selects annotations through the API', () => {
      const { anno, editors } = setup();

      anno.setAnnotations([A, B]);
      anno.setSelected('b');
      flush();

      expect(editors()).toHaveLength(1);

      anno.cancelSelected();
      flush();

      expect(editors()).toHaveLength(0);
    });

    it('emits clickAnnotation without selecting, if the select action is NONE', async () => {
      const { anno, click, pointer, svg } = setup({ userSelectAction: UserSelectAction.NONE });

      const onClick = vi.fn();
      anno.on('clickAnnotation', onClick);

      anno.setAnnotations([A]);
      flush();

      pointer('pointermove', [120, 110]);
      expect(svg.classList.contains('hover')).toBe(false);

      click([120, 110]);
      expect(anno.getSelected()).toHaveLength(0);

      await tick();
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('selects without editing, if the select action is SELECT', () => {
      const { anno, click, editors, shape } = setup({ userSelectAction: UserSelectAction.SELECT });

      anno.setAnnotations([A]);
      flush();

      click([120, 110]);

      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);
      expect(editors()).toHaveLength(0);
      expect(shape('a')!.classList.contains('selected')).toBe(true);
    });

    it('keeps the selection in modal mode', () => {
      const { anno, click, key } = setup({ modalSelect: true });

      anno.setAnnotations([A, C]);
      flush();

      click([120, 110]);
      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);

      click([600, 50]);
      click([450, 300]);
      key('Escape');

      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);

      anno.cancelSelected();
      expect(anno.getSelected()).toHaveLength(0);
    });

    it('toggles modal mode at runtime, without changing the selection', () => {
      const { anno, click, key } = setup();

      anno.setAnnotations([A, C]);
      flush();

      const selected = () => anno.getSelected().map(a => a.id);

      click([120, 110]);
      anno.setModalSelect(true);
      expect(selected()).toEqual(['a']);

      click([450, 300]);
      key('Escape');
      expect(selected()).toEqual(['a']);

      anno.setModalSelect(false);
      expect(selected()).toEqual(['a']);

      click([450, 300]);
      expect(selected()).toEqual(['c']);

      key('Escape');
      expect(selected()).toEqual([]);
    });

    it('selects another annotation through the editor', () => {
      const { anno, editors, pointer } = setup();

      anno.setAnnotations([A, B]);
      flush();

      anno.setSelected('a');
      flush();

      // Click on the editor shape, where B sits inside A
      const handle = editors()[0]!.querySelector('.a9s-shape-handle')!;
      pointer('pointerdown', [170, 140], { target: handle });
      pointer('pointerup', [170, 140], { target: handle });

      expect(anno.getSelected().map(a => a.id)).toEqual(['b']);
    });

    describe('with multi-select', () => {

      it('toggles annotations with a modifier key', () => {
        const { anno, click, editors, shape, svg } = setup({ multiSelect: true });

        anno.setAnnotations([A, C]);
        flush();

        click([120, 110]);
        click([450, 300], { shiftKey: true });

        expect(anno.getSelected().map(a => a.id)).toEqual(['a', 'c']);

        // A multi-selection gets a shared highlight instead of editors
        expect(editors()).toHaveLength(0);
        expect(shape('a')!.classList.contains('selected')).toBe(true);
        expect(svg.querySelectorAll('.a9s-selection .a9s-selected-outline')).toHaveLength(2);

        const union = svg.querySelector('.a9s-selection .a9s-union-fg')!;
        expect([union.getAttribute('x'), union.getAttribute('y'), union.getAttribute('width'), union.getAttribute('height')])
          .toEqual(['100', '100', '400', '250']);

        click([450, 300], { shiftKey: true });

        expect(anno.getSelected().map(a => a.id)).toEqual(['a']);
        expect(editors()).toHaveLength(1);
        expect(svg.querySelector('.a9s-selection')).toBeNull();
      });

      it('does not draw while multiple annotations are selected', () => {
        const { anno, drag, svg } = setup({ multiSelect: true });

        anno.setAnnotations([A, C]);
        anno.setSelected(['a', 'c']);
        flush();

        expect(anno.isDrawingEnabled()).toBe(true);
        expect(svg.querySelector('.a9s-drawing .a9s-rubberband')).toBeNull();

        drag([300, 20], [360, 60]);
        expect(anno.getAnnotations()).toHaveLength(2);
      });

      it('in modal mode, can extend a single selection, and clear a multi-selection', () => {
        const { anno, click, key } = setup({ modalSelect: true, multiSelect: true });

        anno.setAnnotations([A, C]);
        flush();

        const selected = () => anno.getSelected().map(a => a.id);
        const shiftKey = { shiftKey: true };

        click([120, 110]);
        click([450, 300]);
        expect(selected()).toEqual(['a']);

        click([450, 300], shiftKey);
        expect(selected()).toEqual(['a', 'c']);

        // Back to a single annotation, which is locked again
        click([450, 300], shiftKey);
        click([600, 50]);
        key('Escape');
        expect(selected()).toEqual(['a']);

        click([450, 300], shiftKey);
        click([600, 50]);
        expect(selected()).toEqual([]);

        anno.setSelected(['a', 'c']);
        key('Escape');
        expect(selected()).toEqual([]);
      });

      it('replaces the selection without a modifier key', () => {
        const { anno, click } = setup({ multiSelect: true });

        anno.setAnnotations([A, C]);
        flush();

        click([120, 110]);
        click([450, 300]);

        expect(anno.getSelected().map(a => a.id)).toEqual(['c']);
      });

    });

  });

  describe('drawing', () => {

    it('mounts the drawing tool, unless disabled', () => {
      const { anno, svg } = setup();

      expect(svg.classList.contains('drawing')).toBe(true);
      expect(svg.querySelector('.a9s-drawing .a9s-rubberband')).not.toBeNull();

      anno.setDrawingEnabled(false);
      flush();

      expect(anno.isDrawingEnabled()).toBe(false);
      expect(svg.classList.contains('drawing')).toBe(false);
      expect(svg.querySelector('.a9s-drawing .a9s-rubberband')).toBeNull();
    });

    it('draws a rectangle in drag mode', async () => {
      const { anno, editors, pointer, svg } = setup();

      const onCreate = vi.fn();
      anno.on('createAnnotation', onCreate);

      pointer('pointerdown', [400, 250]);
      pointer('pointermove', [450, 300], { buttons: 1 });

      // The tool renders the shape it's drawing
      expect(svg.querySelector('.a9s-rubberband rect.a9s-inner')).not.toBeNull();
      expect(svg.querySelectorAll('.a9s-drafts .a9s-draft')).toHaveLength(0);

      pointer('pointermove', [500, 330], { buttons: 1 });
      pointer('pointerup', [500, 330]);

      const annotations = anno.getAnnotations();
      expect(annotations).toHaveLength(1);
      expect(annotations[0]!.target.selector.geometry).toMatchObject({ x: 400, y: 250, w: 100, h: 80 });

      // The new annotation is selected for editing
      expect(anno.getSelected().map(a => a.id)).toEqual([annotations[0]!.id]);
      expect(editors()).toHaveLength(1);

      await tick();
      expect(onCreate).toHaveBeenCalledTimes(1);
    });

    it('clamps drawing to the image', () => {
      const { anno, drag } = setup();

      drag([600, 350], [700, 450]);

      expect(anno.getAnnotations()[0]!.target.selector.geometry)
        .toMatchObject({ x: 600, y: 350, w: 40, h: 50 });
    });

    it('selects, rather than draws, on a click in drag mode', () => {
      const { anno, click } = setup();

      anno.setAnnotations([A]);
      flush();

      click([120, 110]);

      expect(anno.getAnnotations()).toHaveLength(1);
      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);
      expect(anno.store.getDrafts()).toHaveLength(0);
    });

    it('draws a rectangle in click mode', () => {
      const { anno, click, editors } = setup();

      anno.setAnnotations([A]);
      anno.setDrawingMode('click');
      flush();

      // Clicks are for drawing only
      click([120, 110]);
      expect(anno.getSelected()).toHaveLength(0);

      click([300, 250]);

      const created = anno.getAnnotations().find(a => a.id !== 'a')!;
      expect(created.target.selector.geometry).toMatchObject({
        x: expect.closeTo(120), y: expect.closeTo(110), w: expect.closeTo(180), h: expect.closeTo(140)
      });

      expect(anno.getSelected().map(a => a.id)).toEqual([created.id]);
      expect(editors()).toHaveLength(1);
    });

    it('keeps a polygon selected that was finished by holding the finger still', () => {
      vi.useFakeTimers();

      const { anno, drag, pointer } = setup();
      const touch = { pointerType: 'touch' };

      anno.setDrawingTool('polygon');
      flush();

      drag([100, 100], [300, 100], touch);
      drag([300, 100], [300, 300], touch);

      // Holds still on the last vertex, away from the shape's interior
      pointer('pointerdown', [303, 303], touch);
      pointer('pointermove', [304, 304], { ...touch, buttons: 1 });
      vi.advanceTimersByTime(1500);
      flush();

      const [created] = anno.getAnnotations();
      expect(anno.getSelected().map(a => a.id)).toEqual([created!.id]);

      // Lifting the finger is not a click
      pointer('pointerup', [304, 304], touch);
      expect(anno.getSelected().map(a => a.id)).toEqual([created!.id]);

      vi.useRealTimers();
    });

    it('cancels drawing on Escape', () => {
      const { anno, click, key, svg } = setup({ drawingMode: 'click' });

      click([100, 100]);
      expect(anno.store.getDrafts()).toHaveLength(1);

      key('Escape');

      expect(anno.store.getDrafts()).toHaveLength(0);
      expect(svg.querySelector('.a9s-rubberband rect')).toBeNull();

      // The tool is ready for the next shape
      click([200, 200]);
      click([300, 300]);

      expect(anno.getAnnotations()).toHaveLength(1);
    });

    it('cancels drawing through the API', () => {
      const { anno, click } = setup({ drawingMode: 'click' });

      click([100, 100]);
      anno.cancelDrawing();
      flush();

      expect(anno.store.getDrafts()).toHaveLength(0);
    });

    it('lets the host assign an ID on controlled promotion', () => {
      const { anno, drag } = setup({ draftPromotion: 'controlled' });

      anno.store.observe(({ changes }) => changes.drafts.completed.forEach(({ draftId }) =>
        anno.store.promoteDraft(draftId, { id: 'server-id' })), { scope: 'drafts' });

      drag([400, 250], [500, 330]);

      expect(anno.store.getDrafts()).toHaveLength(0);
      expect(anno.getAnnotations().map(a => a.id)).toEqual(['server-id']);
      expect(geometry(anno, 'server-id')).toMatchObject({ x: 400, y: 250 });
    });

    it('leaves completed drafts to the host, with controlled promotion', () => {
      const { anno, drag, svg } = setup({ draftPromotion: 'controlled' });

      drag([400, 250], [500, 330]);

      expect(anno.getAnnotations()).toHaveLength(0);

      const draft = anno.store.getDrafts()[0]!;
      expect(draft.target.selector).toMatchObject({ geometry: { x: 400, y: 250 } });

      // A completed draft is no longer the tool's: the layer renders it
      expect(svg.querySelectorAll('.a9s-drafts .a9s-draft')).toHaveLength(1);

      anno.store.promoteDraft(draft.draftId);
      flush();

      expect(anno.getAnnotations()).toHaveLength(1);
      expect(svg.querySelectorAll('.a9s-drafts .a9s-draft')).toHaveLength(0);
    });

    it('switches tools', () => {
      const { anno, svg } = setup();

      expect(anno.getDrawingTool()).toBe('rectangle');
      expect(anno.listDrawingTools()).toEqual(expect.arrayContaining(['rectangle', 'polygon']));

      const rectangleTool = svg.querySelector('.a9s-drawing .a9s-rubberband');

      anno.setDrawingTool('polygon');
      flush();

      expect(anno.getDrawingTool()).toBe('polygon');

      const polygonTool = svg.querySelector('.a9s-drawing .a9s-rubberband');
      expect(polygonTool).not.toBeNull();
      expect(polygonTool).not.toBe(rectangleTool);

      expect(() => anno.setDrawingTool('unknown')).toThrow('No drawing tool named "unknown"');
      expect(() => anno.setDrawingMode('hover' as any)).toThrow();
    });

    it('registers custom drawing tools', () => {
      const { anno, svg } = setup();

      anno.registerDrawingTool('test-tool', () => {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'test-tool');
        return g;
      });

      anno.setDrawingTool('test-tool');
      flush();

      expect(anno.listDrawingTools()).toContain('test-tool');
      expect(svg.querySelector('.a9s-drawing .test-tool')).not.toBeNull();
    });

  });

  describe('editing', () => {

    const drag = (t: Pick<ReturnType<typeof setup>, 'pointer'>, handle: Element, from: [number, number], to: [number, number]) => {
      t.pointer('pointerdown', from, { target: handle });
      t.pointer('pointermove', to, { target: handle, buttons: 1 });
      t.pointer('pointerup', to, { target: handle });
    }

    it('moves a shape and records the modification', async () => {
      const t = setup();
      const { anno, editors } = t;

      const onUpdate = vi.fn();
      anno.on('updateAnnotation', onUpdate);

      anno.setUser({ id: 'alice' });
      anno.setAnnotations([{ ...A, target: { ...A.target, creator: { id: 'bob' } } }]);
      anno.setSelected('a');
      flush();

      drag(t, editors()[0]!.querySelector('.a9s-shape-handle')!, [200, 150], [220, 170]);

      expect(geometry(anno, 'a')).toMatchObject({ x: 120, y: 120, w: 200, h: 100 });

      const { target } = anno.getAnnotationById('a')!;
      expect(target.modifiedBy).toEqual({ id: 'alice' });
      expect(Date.parse(target.modified!)).not.toBeNaN();

      // Still selected: dragging is not a click
      expect(anno.getSelected().map(a => a.id)).toEqual(['a']);

      anno.cancelSelected();
      await tick();

      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it('does not record recent edits by the creator', () => {
      const t = setup();
      const { anno, editors } = t;

      anno.setUser({ id: 'alice' });
      anno.setAnnotations([{ ...A, target: { ...A.target, creator: { id: 'alice' }, created: new Date().toISOString() } }]);
      anno.setSelected('a');
      flush();

      drag(t, editors()[0]!.querySelector('.a9s-shape-handle')!, [200, 150], [220, 170]);

      expect(anno.getAnnotationById('a')!.target.modified).toBeUndefined();
    });

    it('undoes and redoes edits with the keyboard', () => {
      const t = setup();
      const { anno, editors, key } = t;

      anno.setAnnotations([A]);
      anno.setSelected('a');
      flush();

      drag(t, editors()[0]!.querySelector('.a9s-shape-handle')!, [200, 150], [220, 170]);
      expect(geometry(anno, 'a').x).toBe(120);

      key('z', { ctrlKey: true });
      expect(geometry(anno, 'a').x).toBe(100);

      key('y', { ctrlKey: true });
      expect(geometry(anno, 'a').x).toBe(120);
    });

    it('deselects on Escape', () => {
      const { anno, editors, key } = setup();

      anno.setAnnotations([A]);
      anno.setSelected('a');
      flush();

      key('Escape');

      expect(anno.getSelected()).toHaveLength(0);
      expect(editors()).toHaveLength(0);
    });

    it('keeps custom editors mounted while the annotation is selected', () => {
      const { anno, shape, svg } = setup();

      const polyline = (points: [number, number][]): Shape => ({
        type: 'POLYLINE',
        geometry: {
          points: points.map(point => ({ type: 'CORNER', point })),
          bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 }
        }
      });

      const onMount = vi.fn();
      const stubEditor = (name: string) => () => {
        onMount(name);
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', name);
        return g;
      }

      anno.registerShapeEditor('POLYLINE', stubEditor('path-editor'));

      const removeLineEditor = anno.registerShapeEditor(
        ({ target: { selector } }) =>
          selector.type === 'POLYLINE' && selector.geometry.points.length === 2,
        stubEditor('line-editor')
      );

      anno.setAnnotations([annotation('line', polyline([[0, 0], [100, 100]]))]);
      anno.setSelected('line');
      flush();

      const lineEditor = svg.querySelector('.line-editor');
      expect(lineEditor).not.toBeNull();
      expect(shape('line')).toBeNull();

      anno.updateAnnotation(annotation('line', polyline([[0, 0], [50, 0], [100, 100]])));
      flush();

      expect(svg.querySelector('.line-editor')).toBe(lineEditor);
      expect(onMount.mock.calls).toEqual([['line-editor']]);

      anno.cancelSelected();
      flush();
      expect(shape('line')).not.toBeNull();

      anno.setSelected('line');
      flush();
      expect(onMount.mock.calls).toEqual([['line-editor'], ['path-editor']]);
      expect(svg.querySelector('.path-editor')).not.toBeNull();

      removeLineEditor();
      flush();
      expect(onMount).toHaveBeenCalledTimes(2);
    });

  });

});
