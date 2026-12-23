import { UserSelectAction } from '@annotorious/core';
import type { AnnotationFilter, AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type {
  DrawingMode,
  ImageAnnotationStore,
  RuntimeImageAnnotation,
  Shape
} from '@annotorious/core-image';
import { isMultiSelectClick, updateSelection } from '../utils';

/** Max. pointer travel between down and up, in screen pixels, for a click **/
export const CLICK_THRESHOLD_PX = 5;

/** Hit test tolerance, in screen pixels **/
const HIT_BUFFER_PX = 4;

const TOUCH_HIT_BUFFER_PX = 10;

export interface LayerPointerOptions {

  /** Image coordinates of the pointer event **/
  toImagePoint(event: PointerEvent): [number, number];

  viewportScale(): number;

  drawingEnabled(): boolean;

  /** The effective drawing mode of the active tool **/
  drawingMode(): DrawingMode;

  filter(): AnnotationFilter<Shape> | undefined;

  modalSelect(): boolean;

  multiSelect(): boolean;

  onClickAnnotation(annotation: RuntimeImageAnnotation, event: PointerEvent): void;

}

/**
 * Hover and click selection on the annotation layer.
 *
 * Press tracking runs in the capture phase on the container, so it sees
 * every pointer event. Click handling runs in the bubble phase on the layer,
 * *after* the drawing tool has seen the event. A click won't change the
 * selection if the tool consumed it (e.g. the polygon tool adding a vertex
 * stops immediate propagation), or if the tool changed the selection itself
 * (e.g. by completing and selecting a shape). Clicks on editors are handled
 * separately, through `onEditorClick`.
 */
export const createLayerPointerHandlers = <E>(
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>,
  state: Pick<AnnotationStateStore<RuntimeImageAnnotation, E>, 'hover' | 'selection'>,
  options: LayerPointerOptions
) => {
  const { hover, selection } = state;

  let press: { x: number, y: number, pointerId: number, onEditor: boolean } | undefined;

  // Pointer up events that qualify as clicks, from the capture phase, with
  // the selection at that time
  const clicks = new WeakMap<PointerEvent, string>();

  const selectionKey = () => selection.selected.map(({ id }) => id).join('\n');

  const isSelectable = (annotation: RuntimeImageAnnotation) =>
    selection.evalSelectAction(annotation) !== UserSelectAction.NONE;

  const isClickDrawing = () =>
    options.drawingEnabled() && options.drawingMode() === 'click';

  const isModalLocked = () =>
    options.modalSelect() && !selection.isEmpty();

  /** Smallest annotation at the pointer, optionally only selectable ones **/
  const hitTest = (event: PointerEvent, selectable = false) => {
    const [x, y] = options.toImagePoint(event);

    const buffer = (event.pointerType === 'touch' ? TOUCH_HIT_BUFFER_PX : HIT_BUFFER_PX) /
      Math.max(options.viewportScale(), 0.000001);

    const hits = store.getAt(x, y, options.filter(), buffer, true);
    return selectable ? hits.find(isSelectable) : hits[0];
  }

  const onClick = (event: PointerEvent) => {
    // In click drawing mode, clicks are for drawing only
    if (isClickDrawing()) {
      if (!selection.isEmpty() && !isModalLocked() && !isMultiSelectClick(event, options.multiSelect()))
        selection.userSelect([], event);

      return;
    }

    const hit = hitTest(event);
    if (hit)
      options.onClickAnnotation(hit, event);

    if (isModalLocked()) return;

    const target = hit && isSelectable(hit) ? hit : hitTest(event, true);

    const next = updateSelection(target?.id, event, selection.selected, options.multiSelect());

    // Nothing to do if the selection stays, or there's nothing to clear
    if (next === undefined || (!target && selection.isEmpty())) return;

    selection.userSelect(next, event);
  }

  /**
   * A click (not a drag) on an editor handle. A click on the shape body
   * selects the smallest selectable annotation under the pointer, so that
   * users can select annotations that sit inside the edited shape. A
   * modifier-click toggles that annotation in a multi-selection.
   */
  const onEditorClick = (event: PointerEvent, annotation: RuntimeImageAnnotation, handle?: string) => {
    if (handle !== 'SHAPE') return;

    options.onClickAnnotation(hitTest(event) ?? annotation, event);

    if (isModalLocked()) return;

    const target = hitTest(event, true) ?? annotation;

    if (isMultiSelectClick(event, options.multiSelect())) {
      const next = updateSelection(target.id, event, selection.selected, true);
      if (next !== undefined) selection.userSelect(next, event);
    } else if (target.id !== annotation.id) {
      selection.userSelect(target.id, event);
    }
  }

  const attach = (container: HTMLElement, layer: SVGSVGElement) => {
    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || !(event.target instanceof Element) || !layer.contains(event.target)) return;

      press = {
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        onEditor: Boolean(event.target.closest('.a9s-editor'))
      };

      // Keyboard shortcuts and tool key handling (e.g. Escape) need focus
      if (!container.contains(document.activeElement))
        layer.focus({ preventScroll: true });
    }

    const onPointerUpCapture = (event: PointerEvent) => {
      if (!press || press.pointerId !== event.pointerId) return;

      const { x, y, onEditor } = press;
      press = undefined;

      if (!onEditor && event.button === 0 &&
        Math.hypot(event.clientX - x, event.clientY - y) < CLICK_THRESHOLD_PX)
        clicks.set(event, selectionKey());
    }

    const onPointerUp = (event: PointerEvent) => {
      const before = clicks.get(event);
      if (before === undefined) return;

      clicks.delete(event);

      // A tool that completed a shape on this click (e.g. a rectangle in
      // click mode) has already selected it
      if (selectionKey() !== before) return;

      onClick(event);
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (press?.pointerId === event.pointerId)
        press = undefined;
    }

    const onPointerMove = (event: PointerEvent) => {
      // A pointer released outside the layer never reported its pointerup
      if (press && event.buttons === 0)
        press = undefined;

      // No hover changes while dragging, or while placing vertices in click mode
      if (press) return;

      const hit = isClickDrawing() ? undefined : hitTest(event);
      hover.set(hit?.id ?? null);
    }

    const onPointerLeave = () => hover.set(null);

    container.addEventListener('pointerdown', onPointerDown, true);
    container.addEventListener('pointerup', onPointerUpCapture, true);
    container.addEventListener('pointercancel', onPointerCancel, true);

    layer.addEventListener('pointerup', onPointerUp);
    layer.addEventListener('pointermove', onPointerMove);
    layer.addEventListener('pointerleave', onPointerLeave);

    return () => {
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('pointerup', onPointerUpCapture, true);
      container.removeEventListener('pointercancel', onPointerCancel, true);

      layer.removeEventListener('pointerup', onPointerUp);
      layer.removeEventListener('pointermove', onPointerMove);
      layer.removeEventListener('pointerleave', onPointerLeave);

      press = undefined;
    }
  }

  return { attach, hitTest, onEditorClick };
}
