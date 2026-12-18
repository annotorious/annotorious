import { createMemo, createRoot, flush } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { createEditOverlaySettings } from '../../src/primitives/create-edit-overlay-settings';
import { buildAnnotatorSettings } from '../../src/state/annotator-settings';

it('updates the overlay view without remounting the tool for unrelated changes', async () => {
  const settings = buildAnnotatorSettings({
    drawingEnabled: true, drawingMode: 'drag', draftPromotion: 'controlled', style: undefined
  });
  const unsubscribe = vi.fn();
  const subscribe = settings.subscribe;
  const subscribeSpy = vi.spyOn(settings, 'subscribe').mockImplementation(listener => {
    const stop = subscribe(listener);
    return () => {
      stop();
      unsubscribe();
    };
  });
  const view = createRoot(dispose => {
    const overlay = createEditOverlaySettings(settings);
    const activeTool = createMemo(() => overlay.drawing.enabled()
      ? { tool: overlay.drawing.tool(), version: overlay.drawing.cancelVersion() }
      : undefined);
    return { ...overlay, activeTool, dispose };
  });
  flush();
  expect(view.drawing.draftPromotion()).toBe('controlled');
  const initialTool = view.activeTool();
  expect(subscribeSpy).toHaveBeenCalledOnce();

  const style = { fill: '#ff0000' } as const;
  settings.setStyle(style);
  settings.drawing.setMode('click');
  expect(view.drawing.currentMode()).toBe('click');
  await vi.waitFor(() => {
    flush();
    expect(view.style()).toBe(style);
    expect(view.drawing.mode()).toBe('click');
  });
  expect(view.activeTool()).toBe(initialTool);

  settings.drawing.cancel();
  await vi.waitFor(() => {
    flush();
    expect(view.activeTool()).not.toBe(initialTool);
    expect(view.activeTool()?.version).toBe(1);
  });

  view.dispose();
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalledOnce());
});
