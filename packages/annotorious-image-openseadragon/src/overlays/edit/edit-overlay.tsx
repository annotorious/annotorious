import OpenSeadragon from 'openseadragon';
import { createMemo, For } from 'solid-js';
import { createEditOverlaySettings } from '../../primitives';
import type { AnnotatorSettingsStore, ImageRegistry } from '../../state';
import { SelectionOverlay } from '../selection';
import { EditOverlayItem } from './edit-overlay-item';
import type {
  AnnotationStateStore,
  RuntimeDraftAnnotation
} from '@annotorious/core';
import {
  createActiveEditors,
  createActiveTool,
  type EditorRegistry,
  type ImageAnnotationStore,
  type RuntimeImageAnnotation,
  type ToolRegistry
} from '@annotorious/core-image';

interface EditOverlayProps<E> {

  viewer: OpenSeadragon.Viewer;

  images: ImageRegistry;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

  settings: AnnotatorSettingsStore;

  editorRegistry: EditorRegistry;

  toolRegistry: ToolRegistry;

  onChangeDraft(source: string | undefined, draftId: string | undefined): void;

  onClickEditor(event: PointerEvent, annotation: RuntimeImageAnnotation): void;

}

export const EditOverlay = <E,>(props: EditOverlayProps<E>) => {
  const images = createMemo(() => props.images.all());

  const { draftPromotion, drawing, style } = createEditOverlaySettings(props.settings);

  const activeTool = createActiveTool(drawing, props.toolRegistry);

  const editors = createActiveEditors(props.store, props.state, props.editorRegistry);

  return (
    <div class="a9s-osd-annotation-layer">
      {props.settings.multiSelect() && (
        <SelectionOverlay 
          viewer={props.viewer} 
          images={props.images} 
          store={props.store} 
          state={props.state} />
      )}
      <For each={images()}>
        {image => (
          <EditOverlayItem
            viewer={props.viewer}
            image={image}
            registry={props.images}
            editors={editors}
            activeTool={activeTool}
            draftPromotion={draftPromotion()}
            currentUser={props.settings.user()}
            store={props.store}
            state={props.state}
            multiSelect={props.settings.multiSelect()}
            style={style()}
            onChangeDraft={draftId => props.onChangeDraft(image.source, draftId)}
            onClickEditor={props.onClickEditor} />
        )}
      </For>
    </div>
  )

}
