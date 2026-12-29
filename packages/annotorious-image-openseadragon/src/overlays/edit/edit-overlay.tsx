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
  createEditors,
  type ImageAnnotationStore,
  type RuntimeImageAnnotation
} from '@annotorious/core-image';

interface EditOverlayProps<E> {

  viewer: OpenSeadragon.Viewer;

  images: ImageRegistry;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

  settings: AnnotatorSettingsStore;

  /** Reports the draft that is being drawn on the given image, or undefined when done **/
  onChangeDraft(source: string | undefined, draftId: string | undefined): void;

}

export const EditOverlay = <E,>(props: EditOverlayProps<E>) => {
  const editors = createEditors(props.store, props.state);

  const images = createMemo(() => props.images.all());

  const { drawing, style } = createEditOverlaySettings(props.settings);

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
            drawing={drawing}
            currentUser={props.settings.user()}
            store={props.store}
            state={props.state}
            multiSelect={props.settings.multiSelect()}
            style={style()}
            onChangeDraft={draftId => props.onChangeDraft(image.source, draftId)} />
        )}
      </For>
    </div>
  )

}
