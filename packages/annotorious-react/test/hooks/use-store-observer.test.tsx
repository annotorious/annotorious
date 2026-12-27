// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAnnotation, StoreObserveOptions } from '@annotorious/core';
import { Origin, useStoreObserver, type StoreChangeEvent } from '../../src';
import { createAnnotation, createTestAnnotator, render, WithAnnotator } from '../fixtures';

type OnChange = (event: StoreChangeEvent<RuntimeAnnotation>) => void;

const setup = () => {
  const annotator = createTestAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

  const onRender = vi.fn();

  // Note that this creates a new callback and options object on every render
  const Probe = (props: { onChange: OnChange, options?: StoreObserveOptions }) => {
    useStoreObserver(event => props.onChange(event), props.options && { ...props.options });
    onRender();
    return null;
  }

  const ui = (onChange: OnChange, options?: StoreObserveOptions) => (
    <WithAnnotator annotator={annotator}>
      <Probe onChange={onChange} {...(options ? { options } : {})} />
    </WithAnnotator>
  );

  return { annotator, onRender, ui };
}

describe('useStoreObserver', () => {

  it('reports store changes without re-rendering, until it unmounts', () => {
    const { annotator, onRender, ui } = setup();
    const onChange = vi.fn();

    const { unmount } = render(ui(onChange));

    act(() => { annotator.removeAnnotation('a1') });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ 
      origin: Origin.LOCAL,
      changes: expect.objectContaining({ deleted: [createAnnotation('a1')] })
    }));
    expect(onRender).toHaveBeenCalledTimes(1);

    unmount();
    annotator.removeAnnotation('a2');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('applies the observe options, and follows changes to them', () => {
    const { annotator, ui } = setup();
    const onChange = vi.fn();

    const { rerender } = render(ui(onChange, { annotations: ['a1'] }));

    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(onChange).not.toHaveBeenCalled();

    rerender(ui(onChange, { annotations: ['a2'] }));

    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed again')) });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('calls the latest callback, without re-subscribing for inline callbacks and options', () => {
    const { annotator, ui } = setup();
    const observe = vi.spyOn(annotator.store, 'observe');

    const first = vi.fn();
    const second = vi.fn();

    const { rerender } = render(ui(first, { annotations: ['a1'] }));
    rerender(ui(second, { annotations: ['a1'] }));

    act(() => { annotator.removeAnnotation('a1') });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(observe).toHaveBeenCalledTimes(1);
  });

});
