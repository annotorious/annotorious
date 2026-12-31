import type OpenSeadragon from 'openseadragon';
import { UserSelectAction } from '@annotorious/core';
import type { AnnotationFilter, AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type { AnnotationIndexes, ImageRegistry } from '../state';
import { updateSelection } from '@annotorious/core-image';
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

  modalSelect: () => boolean;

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

  let pointerDown: { x: number; y: number; pointerId: number; selected: string } | undefined;
  let lastPointerEvent: PointerEvent | undefined;
  
  // Clicks that the drawing tool gets to see first, with the selection at the time of the press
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

    pointerDown = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, selected: selectionKey() };
  }

  const isClickDrawing = () =>
    options.drawingEnabled() && options.drawingMode() === 'click';

  const getNextSelection = (id: string | undefined, event: PointerEvent) =>
    updateSelection(id, event, selection.selected, options.multiSelect(), options.modalSelect());

  /**
   * Reports the click, and updates the selection. If the click was on an open
   * editor, `editedAnnotation` is the annotation it belongs to. Smaller annotations
   * under the pointer take precedence, so that users can select annotations that
   * sit inside the edited shape.
   */
  const onClick = (event: PointerEvent, editedAnnotation?: RuntimeImageAnnotation) => {
    // In click drawing mode, clicks are for drawing only, except on an editor
    if (isClickDrawing() && !editedAnnotation) {
      // Clear, unless the selection should stay as it is (modifier key, or modal lock)
      if (!selection.isEmpty() && getNextSelection(undefined, event) !== undefined)
        selection.userSelect([], event);

      return;
    }

    const point = clientToScreenPoint(viewer, event);

    // Hit test could be empty during editing: points, filter change, UserSelectAction.NONE
    const clicked = hitTest(point) ?? editedAnnotation;
    if (clicked)
      options.onClickAnnotation(clicked, event);

    // May differ from `clicked`, which isn't necessarily selectable
    const target = hitTest(point, true) ?? editedAnnotation;

    const next = getNextSelection(target?.id, event);

    // Selection should stay as it is, or nothing to clear
    if (next === undefined || (!target && selection.isEmpty())) return;

    // Already being edited
    if (next === editedAnnotation?.id) return;

    selection.userSelect(next, event);
  }

  const onPointerUpCapture = (event: PointerEvent) => {
    if (!pointerDown || pointerDown.pointerId !== event.pointerId) return;

    const moved = Math.hypot(
      event.clientX - pointerDown.x,
      event.clientY - pointerDown.y
    );

    const { selected } = pointerDown;
    pointerDown = undefined;

    if (moved >= CLICK_THRESHOLD_PX) return;

    // The tool completed and selected a shape during the press (by holding still, on touch)
    if (selectionKey() !== selected) return;

    // Let the tool consume the click first (e.g. to add a polygon vertex)
    if (options.drawingEnabled() && options.drawingMode() === 'drag')
      pendingClicks.set(event, selected);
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
    if (isClickDrawing() &&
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

  return { destroy, onClick };
}
