import { createMemo, createRoot, flush, from } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { buildAnnotatorSettings, type AnnotatorSettings } from '../../src/state/annotator-settings';

it('provides synchronous settings and a disposable reactive view', async () => {
  const annotatorSettings = buildAnnotatorSettings({
    draftPromotion: 'auto', drawingEnabled: false, drawingMode: 'click', style: undefined
  });
  const unsubscribe = vi.fn();
  const view = createRoot(dispose => ({
    settings: createMemo(() => from<AnnotatorSettings>(next => {
      const stop = annotatorSettings.subscribe(next);
      return () => {
        stop();
        unsubscribe();
      };
    })),
    dispose
  }));
  flush();
  expect(view.settings().drawing.enabled).toBe(false);

  const style = () => ({ fill: '#ff0000' as const });
  annotatorSettings.drawing.setEnabled(true);
  annotatorSettings.drawing.setMode('drag');
  annotatorSettings.drawing.setTool('polygon');
  annotatorSettings.drawing.cancel();
  annotatorSettings.drawing.cancel();
  annotatorSettings.setStyle(style);
  expect(annotatorSettings.drawing.current).toMatchObject({
    enabled: true, mode: 'drag', tool: 'polygon', cancelVersion: 2
  });
  expect(annotatorSettings.style()).toBe(style);

  await vi.waitFor(() => {
    flush();
    expect(view.settings().drawing).toMatchObject({
      enabled: true, mode: 'drag', tool: 'polygon', cancelVersion: 2
    });
    expect(view.settings().style).toBe(style);
  });

  view.dispose();
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalledOnce());
});
