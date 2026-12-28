import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import type { DraftPromotion, DrawingMode, DrawingTool } from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state/annotator-settings';

export interface DrawingSettings {

  draftPromotion: Accessor<DraftPromotion>;

  enabled: Accessor<boolean>;

  mode: Accessor<DrawingMode>;

  tool: Accessor<DrawingTool>;

  cancelVersion: Accessor<number>;

}

export const createEditOverlaySettings = (annotatorSettings: AnnotatorSettingsStore) => {
  // Note: not Solid's `from()`, which yields an async iterable in Solid 2,
  // and would apply settings changes only after a macrotask
  const [settings, setSettings] = createSignal<AnnotatorSettings>(annotatorSettings.current, { ownedWrite: true });

  onCleanup(annotatorSettings.subscribe(value => setSettings(() => value)));

  const drawing: DrawingSettings = {
    draftPromotion: createMemo(() => settings().draftPromotion),
    enabled: createMemo(() => settings().drawing.enabled),
    mode: createMemo(() => settings().drawing.mode),
    tool: createMemo(() => settings().drawing.tool),
    cancelVersion: createMemo(() => settings().drawing.cancelVersion)
  };

  return { drawing, style: () => settings().style };
}
