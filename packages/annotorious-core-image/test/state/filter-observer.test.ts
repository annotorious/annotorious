import { describe, expect, it, vi } from 'vitest';
import type { AnnotationFilter } from '@annotorious/core';
import type { RuntimeDraftImageAnnotation, RuntimeImageAnnotation, Shape } from '../../src/model';
import { observeFilter, type IsVisible } from '../../src/state';

interface Settings { filter: AnnotationFilter<Shape> | undefined, visible: boolean }

const annotation = { id: 'a' } as RuntimeImageAnnotation;

const draft = { draftId: 'd' } as RuntimeDraftImageAnnotation;

const setup = () => {
  let settings: Settings = { filter: undefined, visible: true };
  const listeners = new Set<(settings: Settings) => void>();

  const update = (changes: Partial<Settings>) => {
    settings = { ...settings, ...changes };
    listeners.forEach(listener => listener(settings));
  }

  const subscribe = (listener: (settings: Settings) => void) => {
    listeners.add(listener);
    listener(settings);
    return () => { listeners.delete(listener); };
  }

  const onChange = vi.fn<(isVisible: IsVisible) => void>();
  const stop = observeFilter({ subscribe }, onChange);

  const check = () => {
    const isVisible = onChange.mock.lastCall![0];
    return [isVisible(annotation), isVisible(draft)];
  }

  return { check, onChange, stop, update };
}

describe('observeFilter', () => {

  it('reports visibility for annotations and drafts', () => {
    const { check, update } = setup();
    expect(check()).toEqual([true, true]);

    // Filters don't apply to drafts
    update({ filter: () => false });
    expect(check()).toEqual([false, true]);

    update({ visible: false });
    expect(check()).toEqual([false, false]);

    update({ filter: undefined, visible: true });
    expect(check()).toEqual([true, true]);
  });

  it('stops observing', () => {
    const { onChange, stop, update } = setup();
    stop();
    update({ visible: false });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

});
