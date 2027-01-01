import type OpenSeadragon from 'openseadragon';
import { evalStyle } from '@annotorious/core';
import { buildActiveEditors, isImageAnnotation, isImageAnnotationTarget } from '@annotorious/core-image';
import type { AnnotationIndexes, ImageRegistry } from '../../state';
import { getImageToViewportTransform, getViewportOrientationMatrix } from '../../utils';
import { OrientedOrthographicView } from './oriented-orthographic-view';
import { SyncedDeck } from './synced-deck';
import { buildDeckLayers, type HoveredAnnotation } from './build-deck-layers';
import { createOverlayRows } from './deck-overlay-rows';
import { createAnnotationRows, resolveRenderStyle } from './deck-overlay-utils';
import type { AnnotationRows } from './deck-overlay-utils';
import type {
  AnnotationFilter,
  AnnotationState,
  AnnotationStateStore,
  DrawingStyleExpression,
  RuntimeAnnotation,
  RuntimeDraftAnnotation,
  Selection,
  StoreChangeEvent
} from '@annotorious/core';
import type {
  EditorRegistry,
  ImageAnnotationStore,
  RuntimeImageAnnotation
} from '@annotorious/core-image';

export interface DeckOverlayOptions {

  style: () => DrawingStyleExpression<RuntimeAnnotation> | undefined;

  filter: () => AnnotationFilter | undefined;

}

export const createDeckOverlay = <E>(
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore,
  state: Pick<AnnotationStateStore<RuntimeAnnotation, E>, 'selection' | 'hover'>,
  registry: ImageRegistry,
  imageIndexes: AnnotationIndexes,
  editorRegistry: EditorRegistry,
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

  const deck = new SyncedDeck({
    parent: canvas,
    // Deck.GL prefers WebGPU by default, but its WebGPU canvas isn't multisampled,
    // i.e. shape outlines and polygon edges would lose antialiasing.
    deviceProps: { type: 'webgl' },
    views: new OrientedOrthographicView(),
    controller: false,
    width: deckWidth,
    height: deckHeight
  });

  const rowManager = createOverlayRows();

  let selectedIds = new Set<string>();

  // Annotations with an editor are rendered by the editor. Must be created before this
  // overlay subscribes to the same sources below, so that it is up to date by then.
  const activeEditors = buildActiveEditors(store, state, editorRegistry);

  let hoveredId: string | undefined;
  let hovered: HoveredAnnotation | undefined;

  // Drafts that are currently being drawn, by image source
  const activeDrafts = new Map<string | undefined, string>();

  const isActiveDraft = (draftId: string) => [...activeDrafts.values()].includes(draftId);

  let destroyed = false;

  const renderable = (annotation: RuntimeAnnotation): annotation is RuntimeImageAnnotation => {
    if (!isImageAnnotation(annotation)) return false;

    const source = registry.resolveSource(annotation.target.source);
    const filter = opts.filter();

    return source !== null &&
      registry.get(source) !== undefined &&
      !activeEditors.has(annotation.id) &&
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

  const writeAnnotation = (annotation: RuntimeAnnotation) => {
    if (!renderable(annotation)) {
      rowManager.remove(annotation.id);
      return;
    }

    const source = registry.resolveSource(annotation.target.source);
    if (source === null) return;

    rowManager.write(annotation.id, source, () => rowsForAnnotation(annotation));
  }

  const writeDraft = (draft: RuntimeDraftAnnotation) => {
    const id = `draft:${draft.draftId}`;
    if (isActiveDraft(draft.draftId) || !isImageAnnotationTarget(draft.target)) {
      rowManager.remove(id);
      return;
    }

    const source = registry.resolveSource(draft.target.source);
    if (source === null || !registry.get(source)) {
      rowManager.remove(id);
      return;
    }

    const selector = draft.target.selector;
    rowManager.write(id, source, () => createAnnotationRows(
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
      if (isActiveDraft(draft.draftId) || !isImageAnnotationTarget(draft.target) ||
        registry.resolveSource(draft.target.source) !== source) return;

      const id = `draft:${draft.draftId}`;
      const generated = createAnnotationRows(id, draft.target.selector, resolveRenderStyle());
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

  const writeAnnotationsBulk = (annotations: readonly RuntimeAnnotation[]) => {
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

  // Deck world coordinates are OSD viewport coordinates. Viewer rotation & flip 
  // are part of the camera (like pan and zoom), so that layers don't need updating.
  const getCameraState = () => {
    const bounds = viewer.viewport.getBoundsNoRotate(true);
    const size = viewer.viewport.getContainerSize();
    if (size.x <= 0 || size.y <= 0 || bounds.width <= 0) return undefined;

    // OSD rotates (and flips) around the viewport center
    const center = viewer.viewport.getCenter(true);

    return {
      target: [center.x, center.y, 0] as [number, number, number],
      zoom: -Math.log2(bounds.width / size.x),
      orientation: getViewportOrientationMatrix(viewer.viewport)
    };
  }

  const paintCamera = () => {
    const initialViewState = getCameraState();
    if (!initialViewState) return;

    deck.setProps({ initialViewState });
    deck.redrawSynced();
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
        hovered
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
    event: StoreChangeEvent<RuntimeAnnotation>
  ) => {
    const { drafts, ...annotations } = event.changes;
    const { created } = annotations;

    writeAnnotationsBulk(created);
    annotations.updated.forEach(({ newValue }) => writeAnnotation(newValue));
    annotations.deleted.forEach(annotation => rowManager.remove(annotation.id));

    drafts.started.forEach(writeDraft);
    drafts.updated.forEach(({ newValue }) => writeDraft(newValue));
    ([...drafts.canceled, ...drafts.promoted.map(d => d.draft)]).forEach(removeDraft);

    // The style may depend on annotation content
    if (annotations.updated.some(({ newValue }) => newValue.id === hoveredId))
      updateHoveredStyle();

    submitLayers();
  }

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
    hovered = annotation && isImageAnnotation(annotation)
      ? { annotationId: annotation.id, style: resolveRenderStyle(styleFor(annotation, true)) }
      : undefined;
  }

  const setSelected = (selected: Selection['selected']) => {
    const next = new Set(selected.map(item => item.id));
    const changed = new Set([...selectedIds, ...next]);
    selectedIds = next;
    changed.forEach(id => {
      const annotation = store.getAnnotation(id);
      if (annotation) writeAnnotation(annotation);
    });
    updateHoveredStyle();
    submitLayers();
  }

  const onEditorsChanged = () => {
    selectedIds.forEach(id => {
      const annotation = store.getAnnotation(id);
      if (annotation) writeAnnotation(annotation);
    });
    submitLayers();
  }

  const setHovered = (id: string | null) => {
    hoveredId = id ?? undefined;
    updateHoveredStyle();
    submitLayers();
  }

  const setActiveDraft = (source: string | undefined, draftId: string | undefined) => {
    const previousId = activeDrafts.get(source);
    if (draftId === previousId) return;

    if (draftId === undefined)
      activeDrafts.delete(source);
    else
      activeDrafts.set(source, draftId);

    [previousId, draftId].forEach(id => {
      const draft = id === undefined ? undefined : store.getDraft(id);
      if (draft) writeDraft(draft);
    });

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
    unsubscribeEditors();
    activeEditors.destroy();
    store.unobserve(onStoreChange);
    viewer.removeHandler('update-viewport', onViewportChanged);
    viewer.removeHandler('open', onOpen);
    viewer.removeHandler('resize', onResize);
    deck.finalize();
    canvas.remove();
    rowManager.clear();
  }

  rebuildAll();

  const unsubscribeSelection = state.selection.subscribe(({ selected }) => setSelected(selected));
  const unsubscribeHover = state.hover.subscribe(setHovered);
  const unsubscribeEditors = editorRegistry.subscribe(onEditorsChanged);

  return {
    destroy,
    onImageChanged,
    onImageRemoved,
    refresh,
    refreshTransforms,
    setActiveDraft,
    setFilter,
    setStyle,
    setVisible
  };
}
