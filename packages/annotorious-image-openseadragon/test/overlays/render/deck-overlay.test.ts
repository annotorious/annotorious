import type OpenSeadragon from 'openseadragon';
import { Matrix4 } from '@math.gl/core';
import { createAnnotationStateStore, Origin, type AnnotationFilter, type DrawingStyleExpression, type RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation, type Shape } from '@annotorious/core-image';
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
  getImageToViewportTransform: () => new Matrix4()
}));

vi.mock('openseadragon', () => ({ default: {} }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('DeckGL selection rendering', () => {
  it('renders remote drafts while suppressing local drafts, including on rebuild and promotion', () => {
    vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: vi.fn() }) });
    const viewer = {
      canvas: { appendChild: vi.fn() },
      container: { clientWidth: 100, clientHeight: 100 },
      viewport: {
        getBounds: () => ({ width: 100 }),
        getContainerSize: () => ({ x: 100, y: 100 }),
        getCenter: () => ({ x: 50, y: 50 })
      },
      addHandler: vi.fn(), removeHandler: vi.fn()
    } as unknown as OpenSeadragon.Viewer;
    const image = {} as OpenSeadragon.TiledImage;
    const registry = {
      get: () => image,
      all: () => [{ source: 'image', tiledImage: image }],
      resolveSource: (source: string | undefined) => source ?? 'image'
    } as ImageRegistry;
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    const indexes = buildAnnotationIndexes(store, registry.resolveSource);
    const overlay = createDeckOverlay(viewer, store, state, registry, indexes, {
      filter: () => undefined, style: () => undefined
    });
    const rows = (kind: string): RenderRow[] => {
      const layers = deck.setProps.mock.calls.at(-1)?.[0].layers;
      return layers?.find((layer: { id: string }) => layer.id === `a9s-${kind}-image`)?.props.data ?? [];
    };
    const shape = (points: [number, number][]): Shape => ({
      type: 'POLYGON',
      geometry: { points, bounds: { minX: 10, minY: 10, maxX: 90, maxY: 90 } }
    });
    const localShape: Shape = {
      type: 'POINT',
      geometry: { x: 20, y: 20, bounds: { minX: 20, minY: 20, maxX: 20, maxY: 20 } }
    };
    const local = store.addDraft({ draftId: 'local', target: { selector: localShape } });
    expect(rows('points')).toHaveLength(0);
    const draft = store.addDraft({ draftId: 'remote', target: { selector: shape([[10, 10]]) } }, Origin.REMOTE);
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:remote']);
    store.updateDraft(local, Origin.REMOTE);
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:remote']);
    overlay.refresh();
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:remote']);
    overlay.onImageChanged('image');
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:remote']);

    store.updateDraft({ ...draft, target: { ...draft.target, selector: shape([[10, 10], [90, 10], [90, 10]]) } });
    expect(rows('points')).toHaveLength(0);
    expect(rows('paths')[0]?.path).toEqual([[10, 10], [90, 10]]);
    expect(rows('polygons')).toHaveLength(0);

    store.updateDraft({ ...draft, target: { ...draft.target, selector: shape([[10, 10], [90, 10], [90, 90]]) } });
    expect(rows('polygons')).toHaveLength(1);
    store.deleteDraft('remote');
    expect(rows('polygons')).toHaveLength(0);
    store.completeDraft('local');
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:local']);
    overlay.refresh();
    expect(rows('points').map(row => row.annotationId)).toEqual(['draft:local']);
    const promoted = store.promoteDraft('local');
    expect(rows('points').map(row => row.annotationId)).toEqual([promoted.id]);
    store.addDraft({ draftId: 'local', target: { selector: localShape } }, Origin.REMOTE);
    expect(rows('points').map(row => row.annotationId)).toEqual([promoted.id, 'draft:local']);
    overlay.refresh();
    expect(rows('points').map(row => row.annotationId)).toEqual([promoted.id, 'draft:local']);
    overlay.destroy();
    indexes.destroy();
    state.destroy();
  });

  it.each(['image', undefined])('renders and selects annotations with source %s', source => {
    vi.stubGlobal('document', {
      createElement: () => ({ style: {}, remove: vi.fn() })
    });
    const viewer = {
      canvas: { appendChild: vi.fn() },
      container: { clientWidth: 100, clientHeight: 100 },
      viewport: {
        getBounds: () => ({ width: 100 }),
        getContainerSize: () => ({ x: 100, y: 100 }),
        getCenter: () => ({ x: 50, y: 50 })
      },
      addHandler: vi.fn(),
      removeHandler: vi.fn()
    } as unknown as OpenSeadragon.Viewer;
    const image = {} as OpenSeadragon.TiledImage;
    const registry = {
      get: (source: string) => source === 'image' ? image : undefined,
      all: () => [{ source: 'image', tiledImage: image }],
      resolveSource: (source: string | undefined) => source ?? 'image'
    } as ImageRegistry;
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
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
    let style: DrawingStyleExpression<RuntimeImageAnnotation> | undefined = (_annotation, state) => ({
      fill: state.selected ? '#ff0000' : '#0000ff'
    });
    let filter: AnnotationFilter<Shape> | undefined;
    const imageIndexes = buildAnnotationIndexes(store, registry.resolveSource);
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    state.selection.setSelected('a', false);
    const overlay = createDeckOverlay(viewer, store, state, registry, imageIndexes, {
      filter: () => filter,
      style: () => style
    });
    imageIndexes.rebuild('image');
    overlay.onImageChanged('image');

    const rows = (): RenderRow[] => {
      const layers = deck.setProps.mock.calls.at(-1)?.[0].layers;
      return layers?.find((layer: { id: string }) => layer.id === 'a9s-points-image')?.props.data ?? [];
    };

    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 255]);
    state.selection.clear();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 255]);
    state.hover.set('a');
    state.selection.setSelected('a', false);
    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 255]);
    expect(deck.setProps.mock.calls.at(-1)?.[0].layers[0].props.highlightColor).toEqual([255, 0, 0, 255]);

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
    const polygonRows = layers.find((layer: { id: string }) => layer.id === 'a9s-polygons-image').props.data;
    expect(polygonRows[0].style.fillColor).toEqual([255, 0, 0, 255]);

    store.updateTarget(annotation.target);
    expect(rows()).toHaveLength(0);

    state.selection.setSelected('a', false);
    expect(rows()[0]?.style.fillColor).toEqual([255, 0, 0, 255]);
    state.selection.clear();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 255]);

    style = { fill: '#00ff00' };
    overlay.setStyle();
    expect(rows()[0]?.style.fillColor).toEqual([0, 255, 0, 255]);
    expect(deck.setProps.mock.calls.at(-1)?.[0].layers[0].props.highlightColor).toEqual([0, 255, 0, 255]);

    style = (_annotation, state) => ({ fill: state.hovered ? '#ff0000' : '#0000ff' });
    overlay.setStyle();
    expect(rows()[0]?.style.fillColor).toEqual([0, 0, 255, 255]);
    expect(deck.setProps.mock.calls.at(-1)?.[0].layers[0].props.highlightColor).toEqual([255, 0, 0, 255]);

    filter = () => false;
    overlay.setFilter();
    expect(rows()).toHaveLength(0);
    filter = undefined;
    style = undefined;
    overlay.setStyle();
    overlay.setFilter();
    expect(rows()[0]?.style.fillColor).toEqual([255, 200, 0, 60]);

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
