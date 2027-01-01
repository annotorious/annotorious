import type OpenSeadragon from 'openseadragon';
import { Matrix4 } from '@math.gl/core/matrix';
import { createAnnotationStateStore, type AnnotationFilter, type DrawingStyleExpression, type RuntimeAnnotation, type RuntimeDraftAnnotation } from '@annotorious/core';
import { createEditorRegistry, createActiveEditors, createImageAnnotationStore, type RuntimeImageAnnotation, type RuntimeImageAnnotationTarget, type Shape } from '@annotorious/core-image';
import { createRoot, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeckOverlay } from '../../../src/overlays/render/deck-overlay';
import type { RenderRow } from '../../../src/overlays/render/deck-overlay-utils';
import { buildAnnotationIndexes, type ImageRegistry } from '../../../src/state';

const deck = vi.hoisted(() => ({
  setProps: vi.fn(),
  redraw: vi.fn(),
  finalize: vi.fn()
}));

vi.mock('@deck.gl/core', async importOriginal => ({
  ...await importOriginal<typeof import('@deck.gl/core')>(),
  Deck: class {
    setProps = deck.setProps;
    redraw = deck.redraw;
    finalize = deck.finalize;
  }
}));

vi.mock('../../../src/utils/viewer-utils', () => ({
  getImageToViewportTransform: () => new Matrix4(),
  getViewportOrientationMatrix: () => [1, 0, 0, 1]
}));

vi.mock('openseadragon', () => ({ default: {} }));

const createViewer = () => ({
  canvas: { appendChild: vi.fn() },
  container: { clientWidth: 100, clientHeight: 100 },
  viewport: {
    getBoundsNoRotate: () => ({ width: 100 }),
    getFlip: () => false,
    getRotation: () => 0,
    getContainerSize: () => ({ x: 100, y: 100 }),
    getCenter: () => ({ x: 50, y: 50 })
  },
  addHandler: vi.fn(),
  removeHandler: vi.fn()
}) as unknown as OpenSeadragon.Viewer;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('DeckGL selection rendering', () => {
  it.each(['image', undefined])('renders and selects annotations with source %s', source => {
    vi.stubGlobal('document', {
      createElement: () => ({ style: {}, remove: vi.fn() })
    });
    const viewer = createViewer();
    const image = {} as OpenSeadragon.TiledImage;
    const registry = {
      get: (source: string) => source === 'image' ? image : undefined,
      all: () => [{ source: 'image', tiledImage: image }],
      resolveSource: (source: string | undefined) => source ?? 'image'
    } as ImageRegistry;
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const annotation: RuntimeImageAnnotation = {
      id: 'a',
      bodies: [],
      target: {
        annotationId: 'a',
        ...(source === undefined ? {} : { source }),
        selector: {
          type: 'POINT',
          geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
        }
      }
    };
    store.addAnnotation(annotation);
    let style: DrawingStyleExpression<RuntimeAnnotation> | undefined = (_annotation, state) => ({
      fill: state.selected ? '#ff0000' : '#0000ff'
    });
    let filter: AnnotationFilter | undefined;
    const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    state.selection.setSelected('a', false);
    const editorRegistry = createEditorRegistry();
    const overlay = createDeckOverlay(viewer, store, state, registry, imageIndexes, editorRegistry, {
      filter: () => filter,
      style: () => style
    });
    imageIndexes.rebuild('image');
    overlay.onImageChanged('image');

    const rows = (): RenderRow[] => {
      const layers = deck.setProps.mock.calls.at(-1)?.[0].layers;
      return layers?.find((layer: { id: string }) => layer.id === 'a9s-points-image-0')?.props.data ?? [];
    };

    // Fill color of the first row as rendered, i.e. including the hover style
    const hoveredFill = () => {
      const layers = deck.setProps.mock.calls.at(-1)?.[0].layers;
      const { data, getFillColor } = layers.find((layer: { id: string }) => layer.id === 'a9s-points-image-0').props;
      return getFillColor(data[0]);
    };

    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 64]);
    state.selection.clear();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 64]);
    state.hover.set('a');
    state.selection.setSelected('a', false);
    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 64]);
    expect(hoveredFill()).toEqual([255, 0, 0, 64]);

    state.selection.setSelected('a', true);
    expect(rows()).toHaveLength(0);

    store.updateTarget({
      ...annotation.target,
      selector: {
        type: 'ELLIPSE',
        geometry: { cx: 10, cy: 10, rx: 5, ry: 5, bounds: { minX: 5, minY: 5, maxX: 15, maxY: 15 } }
      }
    });
    const layers = deck.setProps.mock.calls.at(-1)?.[0].layers;
    const polygonRows = layers.find((layer: { id: string }) => layer.id === 'a9s-polygons-image-0').props.data;
    expect(polygonRows[0].style.fillColor).toEqual([255, 0, 0, 64]);

    // Registering an editor hands the selected shape over to it, removing the editor takes it back
    const polygonCount = () => (deck.setProps.mock.calls.at(-1)?.[0].layers as { id: string, props: { data: RenderRow[] } }[])
      .find(layer => layer.id === 'a9s-polygons-image-0')?.props.data.length ?? 0;
    const unregister = editorRegistry.register('ELLIPSE', { component: () => null });
    expect(polygonCount()).toBe(0);
    unregister();
    expect(polygonCount()).toBe(1);

    store.updateTarget(annotation.target);
    expect(rows()).toHaveLength(0);

    state.selection.setSelected('a', false);
    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 64]);
    state.selection.clear();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 64]);

    style = { fill: '#00ff00' };
    overlay.setStyle();
    expect(rows()[0]?.style.fillColor).toEqual([0, 255, 0, 64]);
    expect(hoveredFill()).toEqual([0, 255, 0, 64]);

    style = (_annotation, state) => ({ fill: state.hovered ? '#ff0000' : '#0000ff' });
    overlay.setStyle();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 64]);
    expect(hoveredFill()).toEqual([255, 0, 0, 64]);

    style = (annotation, state) => ({ fill: state.hovered && annotation.bodies.length > 0 ? '#ff0000' : '#0000ff' });
    overlay.setStyle();
    expect(hoveredFill()).toEqual([0, 0, 255, 64]);
    store.updateAnnotation({ ...annotation, bodies: [{ id: 'b', annotationId: 'a' }] });
    expect(hoveredFill()).toEqual([255, 0, 0, 64]);

    filter = () => false;
    overlay.setFilter();
    expect(rows()).toHaveLength(0);
    filter = undefined;
    style = undefined;
    overlay.setStyle();
    overlay.setFilter();
    expect(rows()[0]?.style.fillColor).toEqual([255, 255, 255, 64]);

    overlay.destroy();
    const getAnnotation = vi.spyOn(store, 'getAnnotation');
    state.hover.set(null);
    state.hover.set('a');
    expect(getAnnotation).not.toHaveBeenCalled();
    state.destroy();
    expect(imageIndexes.get('image')?.getAt(10, 10, 1)).toHaveLength(1);
    store.deleteAnnotation('a');
    expect(imageIndexes.all('image')).toHaveLength(0);
    imageIndexes.destroy();
    store.addAnnotation(annotation);
    expect(imageIndexes.get('image')).toBeUndefined();
  });
});

describe('DeckGL and custom annotation types', () => {
  it('ignores annotations that are not image annotations', () => {
    vi.stubGlobal('document', {
      createElement: () => ({ style: {}, remove: vi.fn() })
    });

    const image = {} as OpenSeadragon.TiledImage;

    const registry = {
      get: () => image,
      all: () => [{ source: 'image', tiledImage: image }],
      resolveSource: (source: string | undefined) => source ?? 'image'
    } as unknown as ImageRegistry;

    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);

    const style = vi.fn(() => ({ fill: '#ff0000' as const }));
    const filter = vi.fn(() => true);

    const overlay = createDeckOverlay(createViewer(), store, state, registry, imageIndexes, createEditorRegistry(), {
      filter: () => filter,
      style: () => style
    });

    const rendered = (): string[] =>
      (deck.setProps.mock.calls.at(-1)?.[0].layers as { props: { data: RenderRow[] } }[])
        .flatMap(layer => layer.props.data.map(row => row.annotationId));

    // E.g. added by a plugin
    const custom = (id: string): RuntimeAnnotation =>
      ({ id, bodies: [], target: { annotationId: id, selector: { from: 'a', to: 'b' } } });

    const point: RuntimeImageAnnotation = {
      id: 'custom',
      bodies: [],
      target: {
        annotationId: 'custom',
        selector: { type: 'POINT', geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } } }
      }
    };

    store.addAnnotation(custom('custom'));
    store.updateAnnotation({ ...custom('custom'), properties: { label: 'changed' } });
    state.hover.set('custom');
    state.selection.setSelected('custom', true);
    state.selection.setSelected(['custom'], false);
    overlay.setStyle();
    overlay.setFilter();
    expect(rendered()).toEqual([]);

    // Host apps don't need to expect custom annotations in their style and filter functions
    expect(style).not.toHaveBeenCalled();
    expect(filter).not.toHaveBeenCalled();

    // Type changes
    store.updateAnnotation(point);
    expect(rendered()).toEqual(['custom']);
    store.updateAnnotation(custom('custom'));
    expect(rendered()).toEqual([]);

    store.deleteAnnotation('custom');
    overlay.destroy();
    imageIndexes.destroy();
    state.destroy();
  });
});

describe('DeckGL draft rendering', () => {
  const setup = () => {
    vi.stubGlobal('document', {
      createElement: () => ({ style: {}, remove: vi.fn() })
    });

    const images = ['one', 'two'].map(source => ({ source, tiledImage: {} as OpenSeadragon.TiledImage }));

    const registry = {
      get: (source: string) => images.find(image => image.source === source)?.tiledImage,
      all: () => images,
      resolveSource: (source: string) => source
    } as ImageRegistry;

    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);

    const overlay = createDeckOverlay(createViewer(), store, state, registry, imageIndexes, createEditorRegistry(), {
      filter: () => undefined,
      style: () => undefined
    });

    const startDraft = (draftId: string, source: string) => store.startDraft({
      draftId,
      target: {
        source,
        selector: {
          type: 'POINT',
          geometry: { x: 10, y: 10, bounds: { minX: 10, minY: 10, maxX: 10, maxY: 10 } }
        }
      }
    } as Parameters<typeof store.startDraft>[0]);

    /** IDs of the drafts rendered in the latest frame **/
    const rendered = () => {
      const layers: { id: string, props: { data: RenderRow[] } }[] =
        deck.setProps.mock.calls.at(-1)?.[0].layers;

      return layers
        .filter(layer => layer.id.startsWith('a9s-points-'))
        .flatMap(layer => layer.props.data.map(row => row.annotationId));
    }

    return { overlay, rendered, startDraft, store };
  }

  it('leaves the active draft to the tool, and renders all others', () => {
    const { overlay, rendered, startDraft, store } = setup();

    startDraft('remote', 'one');
    const draft = startDraft('active', 'one');
    overlay.setActiveDraft('one', 'active');
    expect(rendered()).toEqual(['draft:remote']);

    // Stays hidden on updates and rebuilds
    store.updateDraft({ ...draft });
    expect(rendered()).toEqual(['draft:remote']);
    overlay.refresh();
    expect(rendered()).toEqual(['draft:remote']);

    // Completed, but not promoted: no longer rendered by the tool
    overlay.setActiveDraft('one', undefined);
    store.completeDraft('active');
    expect(rendered().sort()).toEqual(['draft:active', 'draft:remote']);

    const { id } = store.promoteDraft('active');
    expect(rendered().sort()).toEqual([id, 'draft:remote'].sort());
  });

  it('supports active drafts on multiple images', () => {
    const { overlay, rendered, startDraft, store } = setup();

    startDraft('a', 'one');
    overlay.setActiveDraft('one', 'a');
    startDraft('b', 'two');
    overlay.setActiveDraft('two', 'b');
    expect(rendered()).toEqual([]);

    overlay.setActiveDraft('two', undefined);
    store.cancelDraft('b');
    expect(rendered()).toEqual([]);
  });
});

describe('DeckGL and shape editors', () => {
  const polyline = (length: number): Shape => ({
    type: 'POLYLINE',
    geometry: {
      points: Array.from({ length }, (_, i) => ({ type: 'CORNER', point: [i * 10, i * 10] })),
      bounds: { minX: 0, minY: 0, maxX: (length - 1) * 10, maxY: (length - 1) * 10 }
    }
  });

  const isLine = ({ target: { selector } }: RuntimeImageAnnotation) =>
    selector.type === 'POLYLINE' && selector.geometry.points.length === 2;

  const LineEditor = () => null;
  const PathEditor = () => null;

  const setup = () => {
    vi.stubGlobal('document', {
      createElement: () => ({ style: {}, remove: vi.fn() })
    });

    const image = {} as OpenSeadragon.TiledImage;

    const registry = {
      get: (source: string) => source === 'image' ? image : undefined,
      all: () => [{ source: 'image', tiledImage: image }],
      resolveSource: (source: string) => source
    } as ImageRegistry;

    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);
    const editorRegistry = createEditorRegistry();

    const overlay = createDeckOverlay(createViewer(), store, state, registry, imageIndexes, editorRegistry, {
      filter: () => undefined,
      style: () => undefined
    });

    // The edit layer's view of the same state
    const editors = createRoot(() => createActiveEditors(store, state, editorRegistry));

    const target = (selector: Shape): RuntimeImageAnnotationTarget =>
      ({ annotationId: 'a', source: 'image', selector });

    store.addAnnotation({ id: 'a', bodies: [], target: target(polyline(2)) });

    const edit = (selector: Shape) => store.updateTarget(target(selector));

    const isRendered = () => {
      const layers: { props: { data: RenderRow[] } }[] = deck.setProps.mock.calls.at(-1)?.[0].layers;
      return layers.some(layer => layer.props.data.some(row => row.annotationId === 'a'));
    }

    const editor = () => {
      flush();
      return editors()[0]?.editor.component;
    }

    return { edit, editor, editorRegistry, isRendered, overlay, state };
  }

  it('hides an annotation until it is deselected, even if its editor no longer matches', () => {
    const { edit, editor, editorRegistry, isRendered, overlay, state } = setup();
    editorRegistry.register(isLine, { component: LineEditor });
    expect(isRendered()).toBe(true);

    state.selection.setSelected('a', true);
    expect(isRendered()).toBe(false);

    edit(polyline(3));
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(LineEditor);

    // Stays hidden on rebuilds, and when unrelated editors are registered
    overlay.refresh();
    expect(isRendered()).toBe(false);
    editorRegistry.register('ELLIPSE', { component: PathEditor });
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(LineEditor);

    state.selection.clear();
    expect(isRendered()).toBe(true);

    // No editor matches anymore
    state.selection.setSelected('a', true);
    expect(isRendered()).toBe(true);
    expect(editor()).toBeUndefined();

    // Matches again
    edit(polyline(2));
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(LineEditor);
  });

  it('agrees with the edit layer if the selection and the shape change at the same time', () => {
    const { edit, editor, editorRegistry, isRendered, state } = setup();
    editorRegistry.register(isLine, { component: LineEditor });

    state.selection.setSelected('a', true);
    edit(polyline(3));
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(LineEditor);

    state.selection.clear();
    state.selection.setSelected('a', true);
    expect(isRendered()).toBe(true);
    expect(editor()).toBeUndefined();
  });

  it('follows changes of the shape type and the registered editors', () => {
    const { edit, editor, editorRegistry, isRendered, state } = setup();
    state.selection.setSelected('a', true);
    expect(isRendered()).toBe(true);

    const removePath = editorRegistry.register('POLYLINE', { component: PathEditor });
    const removeLine = editorRegistry.register(isLine, { component: LineEditor });
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(LineEditor);

    removeLine();
    expect(isRendered()).toBe(false);
    expect(editor()).toBe(PathEditor);

    edit({
      type: 'ELLIPSE',
      geometry: { cx: 10, cy: 10, rx: 5, ry: 5, bounds: { minX: 5, minY: 5, maxX: 15, maxY: 15 } }
    });
    expect(isRendered()).toBe(true);
    expect(editor()).toBeUndefined();

    edit(polyline(2));
    expect(isRendered()).toBe(false);

    removePath();
    expect(isRendered()).toBe(true);
    expect(editor()).toBeUndefined();
  });
});
