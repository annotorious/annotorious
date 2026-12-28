import { createMemo, createRoot, flush } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { createEditOverlaySettings } from '../../src/primitives/create-edit-overlay-settings';
import { buildAnnotatorSettings } from '../../src/state/annotator-settings';

it('updates the overlay view without remounting the tool for unrelated changes', async () => {
  const settings = buildAnnotatorSettings({ 
    draftPromotion: 'auto',
    drawingEnabled: true, 
    drawingMode: 'drag', 
    style: undefined 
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
  const initialTool = view.activeTool();
  expect(subscribeSpy).toHaveBeenCalledOnce();

  const style = { fill: '#ff0000' } as const;
  settings.setStyle(style);
  settings.drawing.setMode('click');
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

it('applies settings changes on a synchronous flush', () => {
  const settings = buildAnnotatorSettings({
    draftPromotion: 'auto',
    drawingEnabled: false,
    drawingMode: 'drag',
    style: undefined
  });

  const view = createRoot(dispose => ({ ...createEditOverlaySettings(settings), dispose }));
  flush();
  expect(view.drawing.tool()).toBe('rectangle');

  // No awaits: each change must be visible right after flush()
  settings.drawing.setTool('polygon');
  flush();
  expect(view.drawing.tool()).toBe('polygon');

  settings.drawing.setMode('click');
  flush();
  expect(view.drawing.mode()).toBe('click');

  settings.drawing.setEnabled(true);
  flush();
  expect(view.drawing.enabled()).toBe(true);

  settings.drawing.cancel();
  flush();
  expect(view.drawing.cancelVersion()).toBe(1);

  const style = { fill: '#ff0000' } as const;
  settings.setStyle(style);
  flush();
  expect(view.style()).toBe(style);

  view.dispose();
});
