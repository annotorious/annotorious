import type OpenSeadragon from 'openseadragon';
import { applyModified } from '@annotorious/core';
import { buildToolEventListener } from './tool-event-listener';
import type { ImageRegistry, RegisteredImage } from '../../state';
import {
  createSelection,
  EditorMount,
  isMultiSelectClick,
  ToolMount,
  updateSelection
} from '@annotorious/core-image';
import { 
  createMemo, 
  createSignal, 
  For, 
  Show,
  type  Accessor
} from 'solid-js';
import type { 
  AnnotationStateStore, 
  DrawingStyleExpression, 
  RuntimeDraftAnnotation,
  User
} from '@annotorious/core';
import type {
  ImageAnnotationStore,
  AnnotationEditorEntry,
  RuntimeImageAnnotation,
  RuntimeImageAnnotationTarget
} from '@annotorious/core-image';
import { 
  convertShapeToImage, 
  clientToScreenPoint, 
  layoutToCSSTransform,
  screenToImagePoint,
  shapeIntersectsRect 
} from '../../utils';
import { 
  createImageScreenLayout, 
  type DrawingSettings
} from '../../primitives';

interface EditOverlayItemProps<E> {

  viewer: OpenSeadragon.Viewer;
  
  image: RegisteredImage;
  
  registry: ImageRegistry;

  editors: Accessor<AnnotationEditorEntry[]>;

  currentUser: User;

  drawing: DrawingSettings;

  multiSelect?: boolean | undefined;

  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;
  
  style?: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  onChangeDraft(draftId: string | undefined): void;

  /** User clicked (rather than dragged) the shape in an editor **/
  onClickEditor(event: PointerEvent, annotation: RuntimeImageAnnotation): void;

}

export const EditOverlayItem = <E,>(props: EditOverlayItemProps<E>) => {
  const [svg, setSVG] = createSignal<SVGSVGElement>();

  const selected = createSelection(props.state);
  
  const size = props.image.tiledImage.getContentSize();

  // This layer item's image screen position & scale
  const layout = createImageScreenLayout(props.viewer, props.image.tiledImage);

  // Active editors on this item's image
  const editors = createMemo(() =>
    (props.multiSelect && selected().length > 1 ? [] : props.editors()).filter(({ annotation }) =>
      props.registry.resolveSource(annotation.target.source) === props.image.source));

  const activeTool = createMemo(() => {
    const tool = props.drawing.enabled() ? props.drawing.tool() : undefined;
    // A new key remounts the tool when drawing is cancelled.
    return tool ? { tool, version: props.drawing.cancelVersion() } : undefined;
  });

  const pointerTransform = {
    toImageCoordinates: (event: PointerEvent): [number, number] => {
      const { x, y } = clientToScreenPoint(props.viewer, event);
      const local = screenToImagePoint(props.image.tiledImage, x, y);
      return [local.x, local.y];
    }
  }

  const addEventListener = buildToolEventListener(
    props.viewer, 
    props.image, 
    props.registry, 
    props.drawing.mode,
    svg);

  let editStart: {
    annotationId: string;
    target: RuntimeImageAnnotationTarget;
    handle?: string;
    x: number;
    y: number;
  } | undefined;

  const onGrabEditor = (event: PointerEvent, annotation: RuntimeImageAnnotation, handle?: string) => {
    editStart = {
      annotationId: annotation.id,
      target: annotation.target,
      x: event.clientX,
      y: event.clientY,
      ...(handle === undefined ? {} : { handle })
    };

    props.viewer.setMouseNavEnabled(false);
  }

  const onReleaseEditor = (event: PointerEvent) => {
    const start = editStart;
    editStart = undefined;

    props.viewer.setMouseNavEnabled(true);

    event.stopPropagation();

    if (!start) return;

    const annotation = props.store.getAnnotation(start.annotationId);

    if (!annotation || props.registry.resolveSource(annotation.target.source) !== props.image.source ||
      props.registry.get(props.image.source) !== props.image.tiledImage)
      return;

    const destination = event.type !== 'pointercancel' && start.handle === 'SHAPE'
      ? props.registry.getImageAt(clientToScreenPoint(props.viewer, event))
      : undefined;

    const image = destination?.tiledImage ?? props.image.tiledImage;
    const nextSource = destination ? destination.source : props.image.source;

    const selector = image === props.image.tiledImage
      ? annotation.target.selector
      : convertShapeToImage(annotation.target.selector, props.image.tiledImage, image);

    const { x: width, y: height } = image.getContentSize();

    if (event.type === 'pointercancel' || !shapeIntersectsRect(selector, width, height)) {
      // Restore the full target, so that a reverted edit doesn't count as a modification
      if (annotation.target.selector !== start.target.selector)
        props.store.updateTarget(start.target);
    } else if (nextSource !== props.image.source && nextSource !== undefined) {
      onChangeTarget({ ...annotation.target, source: nextSource, selector });
    }

    const isClick = event.type !== 'pointercancel' &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5;

    if (isClick && start.handle === 'SHAPE')
      props.onClickEditor(event, annotation);

    // Editors only exist for a single selection: only a modifier-click changes it
    if (isClick && isMultiSelectClick(event, props.multiSelect)) {
      const next = updateSelection(start.annotationId, event, props.state.selection.selected, true);
      if (next !== undefined) props.state.selection.userSelect(next, event);
    }
  }

  const onChangeTarget = (target: RuntimeImageAnnotationTarget) =>
    props.store.updateTarget(applyModified(target, props.currentUser));

  return (
    <svg
      ref={setSVG}
      class="a9s-osd-image-layer"
      viewBox={`0 0 ${size.x} ${size.y}`}
      preserveAspectRatio="none"
      role="application"
      tabindex={0}
      style={{
        left: `${layout().left}px`,
        top: `${layout().top}px`,
        width: `${layout().width}px`,
        height: `${layout().height}px`,
        transform: layoutToCSSTransform(layout()),
        'pointer-events': props.drawing.enabled() ? 'auto' : 'none'
      }}>
      <Show
        when={props.editors().length > 0}
        fallback={
          <Show when={activeTool()} keyed>
            {active => (
              <ToolMount
                tool={active.tool}
                drawingMode={props.drawing.mode()}
                transform={pointerTransform}
                viewportScale={layout().scale || 1}
                addEventListener={addEventListener}
                draftPromotion={props.drawing.draftPromotion()}
                store={props.store}
                selection={props.state.selection}
                user={props.currentUser}
                onChangeDraft={props.onChangeDraft}
                {...(props.image.source === undefined ? {} : { source: props.image.source })} />
            )}
          </Show>
        }>
        <For each={editors()} keyed={item => item.annotation.id}>
          {item => (
            <EditorMount
              editor={item().editor}
              annotation={item().annotation}
              transform={pointerTransform}
              viewportScale={layout().scale || 1}
              {...(props.style === undefined ? {} : { style: props.style })}
              onGrab={(event, handle) => onGrabEditor(event, item().annotation, handle)}
              onRelease={onReleaseEditor}
              onChange={onChangeTarget} />
          )}
        </For>
      </Show>
    </svg>
  )

}

