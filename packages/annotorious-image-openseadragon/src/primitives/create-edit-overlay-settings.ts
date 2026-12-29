import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import {
  createRegistryLookup,
  resolveDrawingMode,
  type DraftPromotion,
  type DrawingMode,
  type RegisteredTool,
  type ToolRegistry
} from '@annotorious/core-image';
import type { AnnotatorSettings, AnnotatorSettingsStore } from '../state/annotator-settings';

export interface DrawingSettings {

  draftPromotion: Accessor<DraftPromotion>;

  enabled: Accessor<boolean>;

  /** The mode enforced by the current tool, or the annotator's preferred mode **/
  mode: Accessor<DrawingMode>;

  tool: Accessor<RegisteredTool | undefined>;

  cancelVersion: Accessor<number>;

}

export const createEditOverlaySettings = (
  annotatorSettings: AnnotatorSettingsStore,
  toolRegistry: ToolRegistry
) => {
  // Note: not Solid's `from()`, which yields an async iterable in Solid 2,
  // and would apply settings changes only after a macrotask
  const [settings, setSettings] = createSignal<AnnotatorSettings>(annotatorSettings.current, { ownedWrite: true });

  onCleanup(annotatorSettings.subscribe(value => setSettings(() => value)));

  const getTool = createRegistryLookup(toolRegistry);

  const tool = createMemo(() => getTool(settings().drawing.tool));

  const drawing: DrawingSettings = {
    draftPromotion: createMemo(() => settings().draftPromotion),
    enabled: createMemo(() => settings().drawing.enabled),
    mode: createMemo(() => resolveDrawingMode(tool(), settings().drawing.mode)),
    tool,
    cancelVersion: createMemo(() => settings().drawing.cancelVersion)
  };

  return { drawing, style: () => settings().style };
}
