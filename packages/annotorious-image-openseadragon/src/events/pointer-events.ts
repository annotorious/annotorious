import type OpenSeadragon from 'openseadragon';
import { UserSelectAction } from '@annotorious/core';
import type { AnnotationFilter, AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { AnnotationIndexes, ImageRegistry } from '../state';
import { isMultiSelectClick, updateSelection } from '@annotorious/core-image';
import type {
  DrawingMode,
  ImageAnnotationStore,
  RuntimeImageAnnotation
} from '@annotorious/core-image';
import { 
  canvasEventToScreenPoint,
  getImageScreenLayout, 
  clientToScreenPoint, 
  screenToImagePoint
} from '../utils/viewer-utils';

const CLICK_THRESHOLD_PX = 5;

const HIT_BUFFER_PX = 4;

interface AttachPointerEventsOptions {

  drawingEnabled: () => boolean;
  
  drawingMode: () => DrawingMode;
    
  getFilter: () => AnnotationFilter<RuntimeImageAnnotation['target']['selector']> | undefined;

  multiSelect: () => boolean;
    
  onClickAnnotation: (annotation: RuntimeImageAnnotation, event: PointerEvent) => void;

}

export const attachPointerEvents = <E>(
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: AnnotationStateStore<RuntimeImageAnnotation, E>,
  registry: ImageRegistry,
  imageIndexes: AnnotationIndexes,
  options: AttachPointerEventsOptions
) => {
  const { selection, hover } = state;

  let pointerDown: { x: number; y: number; pointerId: number } | undefined;
  let lastPointerEvent: PointerEvent | undefined;
  
  // Clicks that the drawing tool gets to see first, with the selection at that time
  const pendingClicks = new WeakMap<PointerEvent, string>();

  const selectionKey = () => selection.selected.map(({ id }) => id).join('\n');

  const hitTest = (point: OpenSeadragon.Point, selectable = false) => {
    const image = registry.getImageAt(point);
    if (!image) return undefined;

    const local = screenToImagePoint(image.tiledImage, point.x, point.y);
    const scale = getImageScreenLayout(image.tiledImage).scale;
    const index = imageIndexes.get(image.source);
    if (!index) return undefined;

    const hits = index.getAt(local.x, local.y, HIT_BUFFER_PX / Math.max(scale, 0.000001));

    const filter = options.getFilter();

    for (const target of hits) {
      const annotation = store.getAnnotation(target.annotationId);
      if (annotation && (!filter || filter(annotation)) &&
        (!selectable || selection.evalSelectAction(annotation) !== UserSelectAction.NONE))
        return annotation;
    }
  }

  // The viewer element may contain other UI on top of the canvas, such as 
  // OSD's navigation buttons, or popups added by the host app.
  const isOnCanvas = (event: PointerEvent) => viewer.canvas.contains(event.target as Node);

  const onPointerMove = (event: PointerEvent) => {
    if (pointerDown) return;

    if (!isOnCanvas(event)) {
      lastPointerEvent = undefined;
      hover.set(null);
      return;
    }

    lastPointerEvent = event;

    const hit = hitTest(clientToScreenPoint(viewer, event));
    hover.set(hit?.id || null);
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary || !isOnCanvas(event)) return;
    if ((event.target as Element).closest('.a9s-editor')) return;

    pointerDown = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  }

  const onClick = (event: PointerEvent) => {
    const point = clientToScreenPoint(viewer, event);

    // In click drawing mode, clicks are for drawing only
    const isClickDrawing = options.drawingEnabled() && options.drawingMode() === 'click';

    const clicked = isClickDrawing ? undefined : hitTest(point);
    if (clicked)
      options.onClickAnnotation(clicked, event);

    const hit = isClickDrawing ? undefined : hitTest(point, true);

    const next = updateSelection(hit?.id, event, selection.selected, options.multiSelect());

    // Nothing to clear if there is no selection
    if (next === undefined || (!hit && selection.isEmpty())) return;

    selection.userSelect(next, event);
  }

  /**
   * A click on the shape of an annotation that is open in an editor. Selects the
   * smallest selectable annotation under the pointer, so that users can select
   * annotations that sit inside the edited shape. A modifier-click toggles that
   * annotation in a multi-selection.
   */
  const onEditorClick = (event: PointerEvent, annotation: RuntimeImageAnnotation) => {
    const point = clientToScreenPoint(viewer, event);

    options.onClickAnnotation(hitTest(point) ?? annotation, event);

    const target = hitTest(point, true) ?? annotation;

    if (isMultiSelectClick(event, options.multiSelect())) {
      const next = updateSelection(target.id, event, selection.selected, true);
      if (next !== undefined) selection.userSelect(next, event);
    } else if (target.id !== annotation.id) {
      selection.userSelect(target.id, event);
    }
  }

  const onPointerUpCapture = (event: PointerEvent) => {
    if (!pointerDown || pointerDown.pointerId !== event.pointerId) return;

    const moved = Math.hypot(
      event.clientX - pointerDown.x,
      event.clientY - pointerDown.y
    );

    pointerDown = undefined;

    if (moved >= CLICK_THRESHOLD_PX) return;

    // Let the tool consume the click first (e.g. to add a polygon vertex)
    if (options.drawingEnabled() && options.drawingMode() === 'drag')
      pendingClicks.set(event, selectionKey());
    else
      onClick(event);
  }

  const onPointerUp = (event: PointerEvent) => {
    const before = pendingClicks.get(event);
    if (before === undefined) return;

    pendingClicks.delete(event);

    // The tool may have completed and selected a shape on this click
    if (selectionKey() === before)
      onClick(event);
  }

  const onCanvasClick = (event: OpenSeadragon.CanvasClickEvent) => {
    if (options.drawingEnabled() && options.drawingMode() === 'click' &&
      registry.getImageAt(canvasEventToScreenPoint(viewer, event)))
      event.preventDefaultAction = true;
  }

  const onPointerLeave = () => {
    lastPointerEvent = undefined;
    pointerDown = undefined;
    hover.set(null);
  }

  const onViewportChanged = () => {
    if (lastPointerEvent && !pointerDown && !options.drawingEnabled() && selection.isEmpty()) {
      const hit = hitTest(clientToScreenPoint(viewer, lastPointerEvent));
      hover.set(hit?.id || null);
    }
  }

  const onSelectionChanged = () => {
    if (!selection.isEmpty() && hover.current)
      hover.set(null);
  }

  const unsubscribeSelection = selection.subscribe(onSelectionChanged);

  viewer.addHandler('canvas-click', onCanvasClick);
  viewer.element.addEventListener('pointermove', onPointerMove);

  // Capture remains available when drag drawing disables OSD's mouse tracker.
  viewer.element.addEventListener('pointerdown', onPointerDown, true);
  viewer.element.addEventListener('pointerup', onPointerUpCapture, true);

  viewer.element.addEventListener('pointerup', onPointerUp);
  viewer.element.addEventListener('pointerleave', onPointerLeave);
  viewer.element.addEventListener('pointercancel', onPointerLeave);

  viewer.addHandler('update-viewport', onViewportChanged);

  const destroy = () => {
    viewer.removeHandler('canvas-click', onCanvasClick);

    viewer.element.removeEventListener('pointermove', onPointerMove);
    viewer.element.removeEventListener('pointerdown', onPointerDown, true);
    viewer.element.removeEventListener('pointerup', onPointerUpCapture, true);
    viewer.element.removeEventListener('pointerup', onPointerUp);
    viewer.element.removeEventListener('pointerleave', onPointerLeave);
    viewer.element.removeEventListener('pointercancel', onPointerLeave);

    viewer.removeHandler('update-viewport', onViewportChanged);

    unsubscribeSelection();

    hover.set(null);
  };

  return { destroy, onEditorClick };
}
