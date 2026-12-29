import { createMemo, createRoot, flush } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { createToolRegistry } from '@annotorious/core-image';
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
    const overlay = createEditOverlaySettings(settings, createToolRegistry());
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

  const tools = createToolRegistry();

  const view = createRoot(dispose => ({ ...createEditOverlaySettings(settings, tools), dispose }));
  flush();
  expect(view.drawing.tool()).toBe(tools.get('rectangle'));

  // No awaits: each change must be visible right after flush()
  settings.drawing.setTool('polygon');
  flush();
  expect(view.drawing.tool()).toBe(tools.get('polygon'));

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

it('applies the drawing mode enforced by the current tool, and follows registry changes', () => {
  const settings = buildAnnotatorSettings({
    draftPromotion: 'auto',
    drawingEnabled: true,
    drawingMode: 'click',
    style: undefined
  });

  const tools = createToolRegistry();

  const view = createRoot(dispose => ({ ...createEditOverlaySettings(settings, tools), dispose }));

  const unregister = tools.register('freehand', { component: () => null, opts: { drawingMode: 'drag' } });
  settings.drawing.setTool('freehand');
  flush();
  expect(view.drawing.tool()).toBe(tools.get('freehand'));
  expect(view.drawing.mode()).toBe('drag');

  unregister();
  flush();
  expect(view.drawing.tool()).toBeUndefined();
  expect(view.drawing.mode()).toBe('click');

  view.dispose();
});
