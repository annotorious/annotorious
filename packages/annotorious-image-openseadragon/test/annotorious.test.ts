import type OpenSeadragon from 'openseadragon';
import { createRoot } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';
import { createOpenSeadragonAnnotator } from '../src/annotorious';
import { attachPointerEvents } from '../src/events/pointer-events';
import { AnnotatorSettingsStore } from '../src/state';

const deck = vi.hoisted(() => ({ setProps: vi.fn() }));
const editOverlay = vi.hoisted(() => ({
  props: undefined as { settings: AnnotatorSettingsStore } | undefined
}));

vi.mock('@deck.gl/core', async importOriginal => ({
  ...await importOriginal<typeof import('@deck.gl/core')>(),
  Deck: class {
    setProps = deck.setProps;
    redraw = vi.fn();
    finalize = vi.fn();
  }
}));
vi.mock('@solidjs/web', async importOriginal => ({
  ...await importOriginal<typeof import('@solidjs/web')>(),
  render: (component: () => unknown) => createRoot(dispose => {
    component();
    return dispose;
  })
}));
vi.mock('../src/events/pointer-events', async importOriginal => {
  const original = await importOriginal<typeof import('../src/events/pointer-events')>();
  return { attachPointerEvents: vi.fn(original.attachPointerEvents) };
});
vi.mock('../src/overlays/edit/edit-overlay', () => ({
  EditOverlay: (props: typeof editOverlay.props) => {
    editOverlay.props = props;
    return null;
  }
}));
vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  editOverlay.props = undefined;
});

it('renders source-less annotations after open and requires sources when a second image appears', () => {
  vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: vi.fn() }) });
  vi.stubGlobal('navigator', { userAgent: 'Windows' });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const viewerHandlers = new Map<string, Set<(event: never) => void>>();
  const worldHandlers = new Map<string, Set<(event: never) => void>>();
  const events = (handlers: Map<string, Set<(event: never) => void>>) => ({
    addHandler: (name: string, handler: (event: never) => void) => {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name)!.add(handler);
    },
    removeHandler: (name: string, handler: (event: never) => void) => handlers.get(name)?.delete(handler)
  });
  const fire = (handlers: Map<string, Set<(event: never) => void>>, name: string, event: object = {}) =>
    handlers.get(name)?.forEach(handler => handler(event as never));
  const items: OpenSeadragon.TiledImage[] = [];
  const canvasClasses = new Set<string>();
  const viewer = {
    ...events(viewerHandlers),
    isOpen: () => items.length > 0,
    world: {
      ...events(worldHandlers),
      getItemCount: () => items.length,
      getItemAt: (index: number) => items[index]
    },
    canvas: {
      appendChild: vi.fn(),
      classList: {
        toggle: (name: string, force: boolean) =>
          force ? canvasClasses.add(name) : canvasClasses.delete(name)
      }
    },
    container: {
      clientWidth: 100,
      clientHeight: 100,
      getBoundingClientRect: () => ({ width: 100, height: 100 })
    },
    element: new EventTarget(),
    viewport: {
      getBounds: () => ({ getBoundingBox: () => ({ x: 0, y: 0, width: 100, height: 100 }) }),
      getBoundsNoRotate: () => ({ width: 100 }),
      getFlip: () => false,
      getRotation: () => 0,
      getContainerSize: () => ({ x: 100, y: 100 }),
      getCenter: () => ({ x: 50, y: 50 }),
      getMaxZoom: () => 10,
      panTo: vi.fn(),
      zoomTo: vi.fn(),
      applyConstraints: vi.fn()
    },
    setMouseNavEnabled: vi.fn()
  } as unknown as OpenSeadragon.Viewer;
  const image = () => ({
    viewer,
    getRotation: () => 0,
    imageToViewportCoordinates: (point: OpenSeadragon.Point) => point,
    viewportToImageRectangle: (rect: OpenSeadragon.Rect) => rect,
    imageToViewportRectangle: vi.fn(() => ({ getCenter: () => ({ x: 10, y: 10 }) })),
    addHandler: vi.fn(),
    removeHandler: vi.fn()
  }) as unknown as OpenSeadragon.TiledImage;
  const annotator = createOpenSeadragonAnnotator(viewer);
  annotator.setAnnotations([{
    id: 'a',
    bodies: [],
    target: {
      selector: {
        type: 'POINT',
        geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
      }
    }
  }]);

  // Drawing is disabled by default
  expect(annotator.isDrawingEnabled()).toBe(false);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  annotator.setDrawingMode('drag');
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  annotator.setDrawingEnabled(true);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);
  annotator.setDrawingMode('click');
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  annotator.setDrawingMode('drag');
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);
  annotator.setSelected('a', false);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  annotator.cancelSelected();
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);
  annotator.setDrawingEnabled(false);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  annotator.setDrawingEnabled(true);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);

  // While hidden, users can navigate, but not draw or interact with annotations
  const pointerOptions = vi.mocked(attachPointerEvents).mock.calls[0]![5];
  const target = annotator.store.getAnnotation('a')!;
  expect(pointerOptions.drawingEnabled()).toBe(true);
  expect(pointerOptions.getFilter()).toBeUndefined();
  const isVisible = vi.fn();
  const stopObserving = annotator.observeAnnotationFilter(fn => isVisible.mockImplementation(fn));
  expect(isVisible(target)).toBe(true);
  annotator.setVisible(false);
  expect(isVisible(target)).toBe(false);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);
  expect(pointerOptions.drawingEnabled()).toBe(false);
  expect(pointerOptions.getFilter()!(target)).toBe(false);
  expect(annotator.isDrawingEnabled()).toBe(true);
  annotator.setVisible(true);
  expect(isVisible(target)).toBe(true);
  stopObserving();
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(false);
  expect(pointerOptions.drawingEnabled()).toBe(true);
  expect(pointerOptions.getFilter()).toBeUndefined();

  expect(editOverlay.props?.settings.style()).toBeUndefined();
  const style = () => ({ fill: '#ff0000' as const });
  annotator.setStyle(style);
  expect(editOverlay.props?.settings.style()).toBe(style);
  annotator.setStyle(undefined);
  expect(editOverlay.props?.settings.style()).toBeUndefined();
  const user = { id: 'editor' };
  annotator.setUser(user);
  expect(editOverlay.props?.settings.user()).toBe(user);
  expect(annotator.getUser()).toBe(user);

  const first = image();
  items.push(first);
  fire(worldHandlers, 'add-item', { item: first });
  fire(viewerHandlers, 'open');
  annotator.fitBounds('a', { immediately: true });
  expect(first.imageToViewportRectangle).toHaveBeenCalledWith(10, 10, 0, 0);
  expect(viewer.viewport.zoomTo).toHaveBeenCalledWith(10, undefined, true);

  const rows = () => {
    const layers = deck.setProps.mock.calls.at(-1)?.[0].layers ?? [];
    return layers.find((layer: { id: string }) => layer.id.startsWith('a9s-points-'))?.props.data ?? [];
  };
  expect(rows()).toHaveLength(1);
  expect(annotator.getAnnotations()[0]!.target.source).toBeUndefined();

  const hasHoverClass = () => canvasClasses.has('a9s-hover');
  annotator.setDrawingEnabled(false);
  expect(hasHoverClass()).toBe(false);
  annotator.state.hover.set('a');
  expect(hasHoverClass()).toBe(true);
  annotator.setVisible(false);
  expect(hasHoverClass()).toBe(false);
  annotator.setVisible(true);
  expect(hasHoverClass()).toBe(true);
  annotator.setDrawingEnabled(true);
  annotator.state.hover.set('a');
  expect(hasHoverClass()).toBe(false);
  annotator.setDrawingEnabled(false);
  expect(hasHoverClass()).toBe(true);
  annotator.state.hover.set(null);
  expect(hasHoverClass()).toBe(false);

  // In modal mode, Escape keeps the selection, and annotations don't look clickable
  const escape = () => viewer.element.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  expect(pointerOptions.modalSelect()).toBe(false);
  annotator.setSelected('a', false);
  annotator.state.hover.set('a');
  expect(hasHoverClass()).toBe(true);
  annotator.setModalSelect(true);
  expect(pointerOptions.modalSelect()).toBe(true);
  expect(hasHoverClass()).toBe(false);
  escape();
  expect(annotator.getSelected()).toHaveLength(1);
  annotator.cancelSelected();
  expect(annotator.getSelected()).toHaveLength(0);
  expect(hasHoverClass()).toBe(true);
  annotator.setSelected('a', false);
  annotator.setModalSelect(false);
  escape();
  expect(annotator.getSelected()).toHaveLength(0);
  annotator.state.hover.set(null);

  annotator.setStyle(style);
  expect(rows()[0].style.fillColor).toEqual([255, 0, 0, 64]);
  annotator.setStyle(undefined);
  annotator.setFilter(() => false);
  expect(rows()).toHaveLength(0);
  annotator.setFilter(undefined);
  expect(rows()).toHaveLength(1);

  annotator.registerImage(first, 'first');
  expect(rows()).toHaveLength(1);
  expect(annotator.getAnnotations()[0]!.target.source).toBeUndefined();

  const second = image();
  items.push(second);
  fire(worldHandlers, 'add-item', { item: second });
  expect(() => annotator.fitBounds('a')).toThrow('source is ambiguous');
  expect(() => annotator.fitBounds('missing')).toThrow('does not exist');
  expect(rows()).toHaveLength(0);
  expect(console.warn).toHaveBeenCalled();

  annotator.registerImage(first, 'first');
  annotator.registerImage(second, 'second');
  const annotation = annotator.getAnnotations()[0]!;
  annotator.updateAnnotation({ ...annotation, target: { ...annotation.target, source: 'first' } });
  annotator.fitBoundsWithConstraints({ id: 'a' });
  expect(viewer.viewport.applyConstraints).toHaveBeenCalledOnce();
  expect(rows()).toHaveLength(1);
  expect(annotator.getAnnotations()[0]!.target.source).toBe('first');

  const undo = Object.assign(new Event('keydown', { cancelable: true }), { key: 'z', ctrlKey: true });
  viewer.element.dispatchEvent(undo);
  expect(undo.defaultPrevented).toBe(true);
  expect(annotator.getAnnotations()[0]!.target.source).toBeUndefined();
  viewer.element.dispatchEvent(Object.assign(new Event('keydown'), { key: 'y', ctrlKey: true }));
  expect(annotator.getAnnotations()[0]!.target.source).toBe('first');

  annotator.unregisterImage('first');
  expect(rows()).toHaveLength(0);
  annotator.registerImage(first, 'first');
  expect(rows()).toHaveLength(1);
  items.reverse();
  fire(worldHandlers, 'item-index-change');
  expect(rows()).toHaveLength(1);

  annotator.setAnnotations([{
    ...annotation,
    id: 'b',
    target: { ...annotation.target, source: 'second' }
  }], false);
  annotator.fitBounds('b');
  expect(second.imageToViewportRectangle).toHaveBeenCalledWith(10, 10, 0, 0);

  annotator.state.hover.set('b');
  expect(hasHoverClass()).toBe(true);
  annotator.destroy();
  expect(hasHoverClass()).toBe(false);
  expect(viewer.setMouseNavEnabled).toHaveBeenLastCalledWith(true);

  const withoutShortcuts = createOpenSeadragonAnnotator(viewer, { undoRedoKeys: false });
  withoutShortcuts.setAnnotations([annotation]);
  withoutShortcuts.updateAnnotation({ ...annotation, target: { ...annotation.target, source: 'second' } });
  const disabledUndo = Object.assign(new Event('keydown', { cancelable: true }), { key: 'z', ctrlKey: true });
  viewer.element.dispatchEvent(disabledUndo);
  expect(disabledUndo.defaultPrevented).toBe(false);
  expect(withoutShortcuts.getAnnotations()[0]!.target.source).toBe('second');
  withoutShortcuts.undo();
  expect(withoutShortcuts.getAnnotations()[0]!.target.source).toBeUndefined();
  withoutShortcuts.setSelected('a', false);
  viewer.element.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  expect(withoutShortcuts.getSelected()).toEqual([]);

  // Escape cancels drawing only if there was nothing to deselect
  const { drawing } = editOverlay.props!.settings;
  expect(drawing.current.cancelVersion).toBe(0);
  viewer.element.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  expect(drawing.current.cancelVersion).toBe(1);
  withoutShortcuts.destroy();
});
