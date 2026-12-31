import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import { resolveDrawingMode } from '../components';
import type { DrawingMode, DrawingTool, RegisteredTool, ToolRegistry } from '../components';

export interface DrawingSettings {

  enabled: Accessor<boolean>;

  /** The annotator's preferred mode. The tool may enforce a different one. **/
  mode: Accessor<DrawingMode>;

  tool: Accessor<DrawingTool>;

  /** Changes on every cancelDrawing call **/
  cancelVersion: Accessor<number>;

}

export interface ActiveTool {

  tool: RegisteredTool;

  /** The mode enforced by the tool, or the annotator's preferred mode **/
  mode: DrawingMode;

  cancelVersion: number;

}

/**
 * The tool to draw with, or undefined if drawing is disabled. Changes identity
 * when the tool needs to (re)mount: on tool, mode, and cancel changes.
 */
export const createActiveTool = (
  drawing: DrawingSettings,
  toolRegistry: ToolRegistry
): Accessor<ActiveTool | undefined> => {
  // Changes when a tool is registered or removed
  const [registryVersion, setRegistryVersion] = createSignal(0, { ownedWrite: true });

  onCleanup(toolRegistry.subscribe(() => setRegistryVersion(version => version + 1)));

  // Memoized separately, so that registering other tools doesn't interrupt a drawing
  const selectedTool = createMemo(() => {
    registryVersion();
    return toolRegistry.get(drawing.tool());
  });

  return createMemo(() => {
    const tool = drawing.enabled() ? selectedTool() : undefined;
    if (!tool) return;

    return {
      tool,
      mode: resolveDrawingMode(tool, drawing.mode()),
      cancelVersion: drawing.cancelVersion()
    };
  });
}
