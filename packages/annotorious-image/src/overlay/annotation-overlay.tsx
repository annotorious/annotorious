import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { UserSelectAction } from '@annotorious/core';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import {
  createEditableAnnotations,
  EditorMount,
  getEditor,
  getTool,
  isImageAnnotation,
  isImageAnnotationTarget,
  ToolMount,
  type AnnotationEditorEntry,
  type ImageAnnotationStore,
  type RuntimeImageAnnotation,
  type RuntimeImageAnnotationTarget
} from '@annotorious/core-image';
import type { AnnotatorSettingsStore } from '../state';
import { AnnotationShape, DraftShape } from './shapes';
import { SelectionLayer } from './selection-layer';
import { CLICK_THRESHOLD_PX, createLayerPointerHandlers } from '../events/pointer-events';
import {
  createAnnotationState,
  createAnnotationList,
  createDraftList,
  createImageLayout,
  createLayerSettings,
  createToolStore
} from '../primitives';
import {
  clientToImagePoint,
  createPointerTransform,
  resolveDrawingMode,
  stampTargetEdit,
  type AnnotatableImage
} from '../utils';

export interface AnnotationOverlayProps<E> {

  container: HTMLElement;

  image: AnnotatableImage;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

  settings: AnnotatorSettingsStore;

  onClickAnnotation(annotation: RuntimeImageAnnotation, event: PointerEvent): void;

}

export const AnnotationOverlay = <E,>(props: AnnotationOverlayProps<E>) => {
  const [svg, setSVG] = createSignal<SVGSVGElement>();

  const settings = createLayerSettings(props.settings);

  const { size, scale } = createImageLayout(props.image, svg);

  const annotationState = createAnnotationState(props.state);

  const annotations = createAnnotationList(props.store);

  const drafts = createDraftList(props.store);

  const { drawing, toolStore } = createToolStore(props.store);

  const editable = createEditableAnnotations(props.store, props.state);

  /** Selection & editing **/

  // With multi-select enabled, multiple selected annotations get one shared
  // highlight instead of individual editors
  const isMultiSelection = createMemo(() =>
    settings.multiSelect() && annotationState.selected().length > 1);

  const editors = createMemo<AnnotationEditorEntry[]>(() => {
    // Re-resolve when editors get registered through the annotator
    settings.registryVersion();

    if (isMultiSelection()) return [];

    const filter = settings.filter();

    return editable().flatMap(annotation => {
      if (filter && !filter(annotation)) return [];
      const editor = getEditor(annotation.target.selector);
      return editor ? [{ annotation, editor }] : [];
    });
  });

  const editing = createMemo(() => new Set(editors().map(({ annotation }) => annotation.id)));

  /** Rendering **/

  // Annotations under an editor are rendered by the editor
  const rendered = createMemo(() => {
    const filter = settings.filter();
    const ids = editing();

    return annotations().filter(annotation =>
      isImageAnnotation(annotation) && !ids.has(annotation.id) && (!filter || filter(annotation)));
  });

  const multiSelected = createMemo(() => {
    if (!isMultiSelection()) return [];

    const ids = new Set(annotationState.selected().map(({ id }) => id));
    const filter = settings.filter();

    return annotations().filter(annotation =>
      ids.has(annotation.id) && isImageAnnotation(annotation) && (!filter || filter(annotation)));
  });

  // Drafts the tool is drawing right now are rendered by the tool
  const visibleDrafts = createMemo(() => {
    const hidden = drawing();
    return drafts().flatMap(({ draftId, target }) =>
      !hidden.has(draftId) && isImageAnnotationTarget(target)
        ? [{ draftId, shape: target.selector }] : []);
  });

  /** Drawing **/

  const activeTool = createMemo(() => {
    if (!settings.drawing.enabled()) return;

    // Re-resolve when tools get registered through the annotator
    settings.registryVersion();

    const tool = getTool(settings.drawing.tool());
    if (!tool) return;

    // A new object (re)mounts the tool on tool, mode, and cancel changes
    return {
      tool,
      mode: resolveDrawingMode(tool, settings.drawing.mode()),
      cancelVersion: settings.drawing.cancelVersion()
    };
  });

  const drawingMode = createMemo(() => activeTool()?.mode ?? settings.drawing.mode());

  const toolTransform = createPointerTransform(svg, size, true);

  const editorTransform = createPointerTransform(svg, size, false);

  const addToolEventListener = (type: string, listener: EventListener, capture?: boolean) => {
    const el = svg();
    if (!el) return;

    const onEvent: EventListener = event => {
      // Keep a drag on the layer, even when it leaves the image
      if (type === 'pointerdown' && drawingMode() === 'drag') {
        const pointer = event as PointerEvent;
        if (pointer.isPrimary && pointer.button === 0)
          el.setPointerCapture?.(pointer.pointerId);
      }

      listener(event);
    }

    el.addEventListener(type, onEvent, capture);
    onCleanup(() => el.removeEventListener(type, onEvent, capture));
  }

  /** Pointer interaction **/

  const pointer = createLayerPointerHandlers(props.store, props.state, {
    toImagePoint: event => {
      const el = svg();
      return el ? clientToImagePoint(el, size(), event) : [NaN, NaN];
    },
    viewportScale: scale,
    drawingEnabled: () => activeTool() !== undefined,
    drawingMode,
    filter: settings.filter,
    modalSelect: settings.modalSelect,
    multiSelect: settings.multiSelect,
    onClickAnnotation: (annotation, event) => props.onClickAnnotation(annotation, event)
  });

  createEffect(svg, el => el ? pointer.attach(props.container, el) : undefined);

  // Show a pointer cursor only if a click would select the hovered annotation
  const isHoverSelectable = createMemo(() => {
    const id = annotationState.hovered();
    if (!id || (settings.modalSelect() && annotationState.selected().length > 0)) return false;

    const annotation = props.store.getAnnotation(id);
    return annotation
      ? props.state.selection.evalSelectAction(annotation) !== UserSelectAction.NONE
      : false;
  });

  /** Editing **/

  let editStart: {
    annotation: RuntimeImageAnnotation,
    handle?: string | undefined,
    x: number,
    y: number
  } | undefined;

  const onGrabEditor = (event: PointerEvent, annotation: RuntimeImageAnnotation, handle?: string) => {
    editStart = { annotation, handle, x: event.clientX, y: event.clientY };
  }

  const onReleaseEditor = (event: PointerEvent) => {
    const start = editStart;
    editStart = undefined;

    if (!start || event.type === 'pointercancel') return;

    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < CLICK_THRESHOLD_PX)
      pointer.onEditorClick(event, start.annotation, start.handle);
  }

  // EditorMount's style prop is optional, and must not be set to undefined
  const editorStyle = createMemo(() => {
    const style = settings.style();
    return style === undefined ? {} : { style };
  });

  const onChangeTarget = (target: RuntimeImageAnnotationTarget) =>
    props.store.updateTarget(stampTargetEdit(target, settings.user()));

  return (
    <svg
      ref={setSVG}
      class={['a9s-annotationlayer', {
        drawing: activeTool() !== undefined,
        editing: editors().length > 0,
        hidden: !settings.visible(),
        hover: isHoverSelectable()
      }]}
      role="application"
      tabindex={0}
      viewBox={`0 0 ${size().width} ${size().height}`}
      preserveAspectRatio="none">
      <g class="a9s-annotations">
        <For each={rendered()} keyed={annotation => annotation.id}>
          {annotation => (
            <AnnotationShape
              annotation={annotation()}
              state={annotationState.get(annotation().id)}
              style={settings.style()}
              viewportScale={scale()} />
          )}
        </For>
      </g>

      <g class="a9s-drafts">
        <For each={visibleDrafts()} keyed={draft => draft.draftId}>
          {draft => (
            <DraftShape
              draftId={draft().draftId}
              shape={draft().shape}
              viewportScale={scale()} />
          )}
        </For>
      </g>

      <Show when={isMultiSelection()}>
        <SelectionLayer selected={multiSelected()} viewportScale={scale()} />
      </Show>

      <g class="a9s-drawing">
        {/* Tools attach their listeners to the layer element on mount */}
        <Show when={svg()}>
          <Show
            when={editors().length > 0}
            fallback={
              <Show when={activeTool()} keyed>
                {active => (
                  <ToolMount
                    tool={active.tool}
                    drawingMode={active.mode}
                    transform={toolTransform}
                    viewportScale={scale()}
                    addEventListener={addToolEventListener}
                    draftPromotion={settings.draftPromotion()}
                    store={toolStore}
                    selection={props.state.selection}
                    user={settings.user()} />
                )}
              </Show>
            }>
            <For each={editors()} keyed={item => item.annotation.id}>
              {item => (
                <EditorMount
                  editor={item().editor}
                  annotation={item().annotation}
                  transform={editorTransform}
                  viewportScale={scale()}
                  {...editorStyle()}
                  customState={annotationState.getCustom(item().annotation.id)}
                  onGrab={(event, handle) => onGrabEditor(event, item().annotation, handle)}
                  onRelease={onReleaseEditor}
                  onChange={onChangeTarget} />
              )}
            </For>
          </Show>
        </Show>
      </g>
    </svg>
  )

}
