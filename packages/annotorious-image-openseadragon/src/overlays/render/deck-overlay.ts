import type OpenSeadragon from 'openseadragon';
import { Deck, OrthographicView } from '@deck.gl/core';
import { evalStyle, Origin } from '@annotorious/core';
import { getEditor, isImageAnnotationTarget } from '@annotorious/core-image';
import type { AnnotationIndexes, ImageRegistry } from '../../state';
import { getImageToViewportTransform } from '../../utils';
import { buildDeckLayers } from './build-deck-layers';
import { createOverlayRows } from './deck-overlay-rows';
import { createAnnotationRows, createDraftRows, resolveRenderStyle } from './deck-overlay-utils';
import type { AnnotationRows, RenderStyle } from './deck-overlay-utils';
import type {
  AnnotationFilter,
  AnnotationState,
  AnnotationStateStore,
  DrawingStyleExpression,
  RuntimeDraftAnnotation,
  Selection,
  StoreChangeEvent
} from '@annotorious/core';
import type {
  ImageAnnotationStore,
  RuntimeImageAnnotation,
  Shape
} from '@annotorious/core-image';

export interface DeckOverlayOptions {

  style: () => DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  filter: () => AnnotationFilter<Shape> | undefined;

}

export const createDeckOverlay = <E>(
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'selection' | 'hover'>,
  registry: ImageRegistry,
  imageIndexes: AnnotationIndexes,
  opts: DeckOverlayOptions
) => {
  const canvas = document.createElement('div');

  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none'
  });

  viewer.canvas.appendChild(canvas);

  let deckWidth = viewer.container.clientWidth;
  let deckHeight = viewer.container.clientHeight;

  const deck = new Deck<OrthographicView>({
    parent: canvas,
    views: new OrthographicView(),
    controller: false,
    width: deckWidth,
    height: deckHeight
  });

  const rowManager = createOverlayRows();

  const localDraftIds = new Set<string>();
  let selectedIds = new Set<string>();
  let editableIds = new Set<string>();

  let hoveredId: string | undefined;
  let hoveredStyle: RenderStyle | undefined;

  let destroyed = false;

  const renderable = (annotation: RuntimeImageAnnotation) => {
    const source = registry.resolveSource(annotation.target.source);
    const filter = opts.filter();

    return source !== null &&
      registry.get(source) !== undefined &&
      !(editableIds.has(annotation.id) && getEditor(annotation.target.selector)) &&
      (!filter || filter(annotation));
  }

  const stateFor = (id: string, hovered = false): AnnotationState => ({
    selected: selectedIds.has(id),
    hovered
  });

  const styleFor = (annotation: RuntimeImageAnnotation, hovered = false) => {
    const style = opts.style();
    return style === undefined ? undefined : evalStyle(annotation, style, stateFor(annotation.id, hovered));
  }

  const rowsForAnnotation = (annotation: RuntimeImageAnnotation) => createAnnotationRows(
    annotation.id,
    annotation.target.selector,
    resolveRenderStyle(styleFor(annotation))
  );

  const writeAnnotation = (annotation: RuntimeImageAnnotation) => {
    const source = registry.resolveSource(annotation.target.source);

    if (!renderable(annotation) || source === null) {
      rowManager.remove(annotation.id);
      return;
    }

    rowManager.write(annotation.id, source, () => rowsForAnnotation(annotation));
  }

  const writeDraft = (draft: RuntimeDraftAnnotation) => {
    const id = `draft:${draft.draftId}`;
    if (localDraftIds.has(draft.draftId)) {
      rowManager.remove(id);
      return;
    }
    if (!isImageAnnotationTarget(draft.target)) {
      rowManager.remove(id);
      return;
    }

    const source = registry.resolveSource(draft.target.source);
    if (source === null || !registry.get(source)) {
      rowManager.remove(id);
      return;
    }

    const selector = draft.target.selector;
    rowManager.write(id, source, () => createDraftRows(
      id,
      selector,
      resolveRenderStyle(undefined)
    ));
  }

  const removeDraft = (draft: RuntimeDraftAnnotation) => rowManager.remove(`draft:${draft.draftId}`);

  const rebuildSource = (source: string | undefined, render = true) => {
    rowManager.clearSource(source);

    if (!registry.get(source)) {
      if (render) submitLayers();
      return;
    }

    const batch: AnnotationRows = { points: [], polygons: [], paths: [] };

    imageIndexes.all(source).forEach(target => {
      const annotation = store.getAnnotation(target.annotationId);
      if (!annotation || !renderable(annotation)) return;
      const generated = rowsForAnnotation(annotation);
      rowManager.collect(batch, annotation.id, source, generated);
    });

    store.getDrafts().forEach(draft => {
      if (localDraftIds.has(draft.draftId) || !isImageAnnotationTarget(draft.target) ||
        registry.resolveSource(draft.target.source) !== source) return;
      const id = `draft:${draft.draftId}`;
      const generated = createDraftRows(id, draft.target.selector, resolveRenderStyle());
      rowManager.collect(batch, id, source, generated);
    });

    rowManager.upsertBatch(source, batch);
    if (render) submitLayers();
  }

  const rebuildAll = () => {
    const sources = new Set([
      ...registry.all().map(({ source }) => source),
      ...rowManager.sources()
    ]);

    sources.forEach(source => rebuildSource(source, false));
    submitLayers();
  }

  const writeAnnotationsBulk = (annotations: readonly RuntimeImageAnnotation[]) => {
    const batches = new Map<string | undefined, AnnotationRows>();

    annotations.forEach(annotation => {
      if (!renderable(annotation)) return;
      const source = registry.resolveSource(annotation.target.source);
      if (source === null) return;

      const generated = rowsForAnnotation(annotation);
      let batch = batches.get(source);
      if (!batch) {
        batch = { points: [], polygons: [], paths: [] };
        batches.set(source, batch);
      }

      rowManager.collect(batch, annotation.id, source, generated);
    });

    batches.forEach((batch, source) => rowManager.upsertBatch(source, batch));
  }

  const resize = () => {
    const width = viewer.container.clientWidth;
    const height = viewer.container.clientHeight;
    if (width === deckWidth && height === deckHeight) return;

    deckWidth = width;
    deckHeight = height;
    deck.setProps({ width, height });
  }

  const getCameraState = () => {
    const bounds = viewer.viewport.getBounds(true);
    const size = viewer.viewport.getContainerSize();
    if (size.x <= 0 || size.y <= 0 || bounds.width <= 0) return undefined;

    const center = viewer.viewport.getCenter(true);

    return {
      target: [center.x, center.y, 0] as [number, number, number],
      zoom: -Math.log2(bounds.width / size.x)
    };
  }

  const paintCamera = () => {
    const initialViewState = getCameraState();
    if (!initialViewState) return;

    deck.setProps({ initialViewState });
    deck.redraw();
  }

  const submitLayers = () => {
    if (destroyed) return;

    resize();
    const layers = registry.all().flatMap(({ source, tiledImage }) => {
      const modelMatrix = getImageToViewportTransform(tiledImage);

      return buildDeckLayers({
        source,
        ...rowManager.layerData(source, hoveredId),
        modelMatrix,
        hoverStyle: hoveredStyle
      });
    });

    const initialViewState = getCameraState();
    deck.setProps({
      width: deckWidth,
      height: deckHeight,
      ...(initialViewState ? { initialViewState } : {}),
      layers
    });
    deck.redraw();
  }

  const onStoreChange = (
    event: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>
  ) => {
    const { drafts, ...annotations } = event.changes;
    const created = annotations.created || [];

    writeAnnotationsBulk(created);
    (annotations.updated || []).forEach(({ newValue }) => writeAnnotation(newValue));
    (annotations.deleted || []).forEach(annotation => rowManager.remove(annotation.id));

    (drafts.created || []).forEach(draft => {
      if (event.origin === Origin.REMOTE) localDraftIds.delete(draft.draftId);
      writeDraft(draft);
    });
    (drafts.updated || []).forEach(({ newValue }) => writeDraft(newValue));
    (drafts.completed || []).forEach(draft => {
      localDraftIds.delete(draft.draftId);
      writeDraft(draft);
    });
    (drafts.deleted || []).forEach(draft => {
      localDraftIds.delete(draft.draftId);
      removeDraft(draft);
    });

    submitLayers();
  }

  const onLocalDraftChange = (
    event: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>
  ) => {
    (event.changes.drafts.created || []).forEach(draft => localDraftIds.add(draft.draftId));
  }

  store.observe(onLocalDraftChange, { scope: 'drafts', origin: Origin.LOCAL });
  store.observe(onStoreChange);

  const onViewportChanged = () => {
    resize();
    paintCamera();
  };

  const onOpen = () => rebuildAll();
  const onResize = onViewportChanged;

  viewer.addHandler('update-viewport', onViewportChanged);
  viewer.addHandler('open', onOpen);
  viewer.addHandler('resize', onResize);

  const refresh = () => rebuildAll();

  const onImageChanged = (source: string | undefined) => rebuildSource(source);

  const onImageRemoved = (source: string | undefined) => rebuildSource(source);

  const refreshTransforms = () => submitLayers();

  const updateHoveredStyle = () => {
    const annotation = hoveredId ? store.getAnnotation(hoveredId) : undefined;
    hoveredStyle = annotation
      ? resolveRenderStyle(styleFor(annotation, true))
      : undefined;
  }

  const setSelected = (selected: Selection['selected']) => {
    const next = new Set(selected.map(item => item.id));
    const changed = new Set([...selectedIds, ...next]);
    selectedIds = next;
    editableIds = new Set(selected.filter(item => item.editable).map(item => item.id));
    changed.forEach(id => {
      const annotation = store.getAnnotation(id);
      if (annotation) writeAnnotation(annotation);
    });
    updateHoveredStyle();
    submitLayers();
  }

  const setHovered = (id: string | null) => {
    hoveredId = id ?? undefined;
    updateHoveredStyle();
    submitLayers();
  }

  const setFilter = () => rebuildAll();

  const setStyle = () => {
    updateHoveredStyle();
    rebuildAll();
  }

  const setVisible = (visible: boolean) => {
    canvas.style.display = visible ? '' : 'none';
  }

  const destroy = () => {
    destroyed = true;
    unsubscribeSelection();
    unsubscribeHover();
    store.unobserve(onLocalDraftChange);
    store.unobserve(onStoreChange);
    viewer.removeHandler('update-viewport', onViewportChanged);
    viewer.removeHandler('open', onOpen);
    viewer.removeHandler('resize', onResize);
    deck.finalize();
    canvas.remove();
    rowManager.clear();
    localDraftIds.clear();
  }

  rebuildAll();

  const unsubscribeSelection = state.selection.subscribe(({ selected }) => setSelected(selected));
  const unsubscribeHover = state.hover.subscribe(setHovered);

  return {
    destroy,
    onImageChanged,
    onImageRemoved,
    refresh,
    refreshTransforms,
    setFilter,
    setStyle,
    setVisible
  };
}
