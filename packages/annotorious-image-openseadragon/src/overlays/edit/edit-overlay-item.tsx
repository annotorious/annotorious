import type OpenSeadragon from 'openseadragon';
import { applyModified } from '@annotorious/core';
import { buildToolEventListener } from './tool-event-listener';
import type { ImageRegistry, RegisteredImage } from '../../state';
import {
  createSelection,
  EditorMount,
  ToolMount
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
  ActiveTool,
  AnnotationEditorEntry,
  DraftPromotion,
  ImageAnnotationStore,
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
import { createImageScreenLayout } from '../../primitives';

interface EditOverlayItemProps<E> {

  viewer: OpenSeadragon.Viewer;
  
  image: RegisteredImage;
  
  registry: ImageRegistry;

  editors: Accessor<AnnotationEditorEntry[]>;

  activeTool: Accessor<ActiveTool | undefined>;

  currentUser: User;

  draftPromotion: DraftPromotion;

  multiSelect?: boolean | undefined;

  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;
  
  style?: DrawingStyleExpression<RuntimeImageAnnotation> | undefined;

  onChangeDraft(draftId: string | undefined): void;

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
    () => props.activeTool()?.mode,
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

    if (event.type !== 'pointercancel' && start.handle === 'SHAPE' &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5)
      props.onClickEditor(event, annotation);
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
        'pointer-events': props.activeTool() ? 'auto' : 'none'
      }}>
      <Show
        when={props.editors().length > 0}
        fallback={
          <Show when={props.activeTool()} keyed>
            {active => (
              <ToolMount
                tool={active.tool}
                drawingMode={active.mode}
                transform={pointerTransform}
                viewportScale={layout().scale || 1}
                addEventListener={addEventListener}
                draftPromotion={props.draftPromotion}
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

