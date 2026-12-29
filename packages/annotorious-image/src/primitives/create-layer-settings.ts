import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import type { AnnotationFilter, DrawingStyleExpression, User } from '@annotorious/core';
import type {
  DraftPromotion,
  DrawingMode,
  DrawingTool,
  RuntimeImageAnnotation,
  Shape
} from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state';

export interface LayerSettings {

  draftPromotion: Accessor<DraftPromotion>;

  drawing: {

    enabled: Accessor<boolean>;

    mode: Accessor<DrawingMode>;

    tool: Accessor<DrawingTool>;

    cancelVersion: Accessor<number>;

  };

  filter: Accessor<AnnotationFilter<Shape> | undefined>;

  modalSelect: Accessor<boolean>;

  multiSelect: Accessor<boolean>;

  registryVersion: Accessor<number>;

  style: Accessor<DrawingStyleExpression<RuntimeImageAnnotation> | undefined>;

  user: Accessor<User>;

  visible: Accessor<boolean>;

}

/** Bridges the annotator settings nanostore into fine-grained Solid accessors **/
export const createLayerSettings = (store: AnnotatorSettingsStore): LayerSettings => {
  // Note: not Solid's `from()`, which yields an async iterable in Solid 2,
  // and would apply settings changes only after a macrotask
  const [settings, setSettings] = createSignal<AnnotatorSettings>(store.current, { ownedWrite: true });

  onCleanup(store.subscribe(value => setSettings(() => value)));

  return {
    draftPromotion: createMemo(() => settings().draftPromotion),
    drawing: {
      enabled: createMemo(() => settings().drawing.enabled),
      mode: createMemo(() => settings().drawing.mode),
      tool: createMemo(() => settings().drawing.tool),
      cancelVersion: createMemo(() => settings().drawing.cancelVersion)
    },
    filter: createMemo(() => settings().filter),
    modalSelect: createMemo(() => settings().modalSelect),
    multiSelect: createMemo(() => settings().multiSelect),
    registryVersion: createMemo(() => settings().registryVersion),
    style: createMemo(() => settings().style),
    user: createMemo(() => settings().user),
    visible: createMemo(() => settings().visible)
  };
}
