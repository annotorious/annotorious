import { describe, expect, it, vi } from 'vitest';
import { buildAnnotatorSettings } from '../../src/state';

const create = () => buildAnnotatorSettings({
  draftPromotion: 'auto',
  drawingEnabled: true,
  drawingMode: 'drag',
  style: undefined
});

describe('annotator settings', () => {
  it('starts with defaults and an anonymous user', () => {
    const settings = create();

    expect(settings.drawing.current).toEqual({ enabled: true, mode: 'drag', tool: 'rectangle', cancelVersion: 0 });
    expect(settings.modalSelect()).toBe(false);
    expect(settings.multiSelect()).toBe(false);
    expect(settings.visible()).toBe(true);
    expect(settings.user().id).toBeTruthy();
  });

  it('updates synchronously and notifies subscribers', () => {
    const settings = create();
    const listener = vi.fn();
    settings.subscribe(listener);
    listener.mockClear();

    settings.drawing.setTool('polygon');
    settings.drawing.setMode('click');
    settings.drawing.setEnabled(false);
    settings.drawing.cancel();

    expect(settings.drawing.current).toEqual({ enabled: false, mode: 'click', tool: 'polygon', cancelVersion: 1 });

    const filter = () => true;
    const style = { fill: '#ff0000' as const };
    const user = { id: 'alice' };

    settings.setFilter(filter);
    settings.setStyle(style);
    settings.setUser(user);
    settings.setVisible(false);
    settings.refreshRegistry();

    expect(settings.filter()).toBe(filter);
    expect(settings.style()).toBe(style);
    expect(settings.user()).toBe(user);
    expect(settings.visible()).toBe(false);
    expect(settings.current.registryVersion).toBe(1);
    expect(listener).toHaveBeenCalledTimes(9);
  });
});
