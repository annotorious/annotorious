import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import type { DrawingStyleExpression } from '@annotorious/core';
import type { DraftPromotion, DrawingSettings, RuntimeImageAnnotation } from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state/annotator-settings';

export interface EditOverlaySettings {

  draftPromotion: Accessor<DraftPromotion>;

  drawing: DrawingSettings;

  style: Accessor<DrawingStyleExpression<RuntimeImageAnnotation> | undefined>;

}

/** Bridges the annotator settings nanostore into fine-grained Solid accessors **/
export const createEditOverlaySettings = (store: AnnotatorSettingsStore): EditOverlaySettings => {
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
    style: createMemo(() => settings().style)
  };
}
