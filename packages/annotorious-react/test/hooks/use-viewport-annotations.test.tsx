// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Annotator } from '@annotorious/core';
import { useViewportAnnotations } from '../../src';
import { createAnnotation, createTestAnnotator, getComment, render, WithAnnotator } from '../fixtures';

const setup = (annotator: Annotator | undefined, debounce?: number) => {
  const onRender = vi.fn();

  const Probe = () => {
    const visible = useViewportAnnotations(debounce);
    onRender();
    return <>{visible.map(getComment).join(',')}</>;
  }

  return { ...render(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>), onRender };
}

const createAnnotator = () => createTestAnnotator([
  createAnnotation('a1', 'one'), 
  createAnnotation('a2', 'two'), 
  createAnnotation('a3', 'three')
]);

afterEach(() => {
  vi.useRealTimers();
});

describe('useViewportAnnotations', () => {

  it('returns an empty list while there is no annotator', () => {
    expect(setup(undefined).container.textContent).toBe('');
  });

  it('returns the annotations that are in the viewport when mounting', () => {
    const annotator = createAnnotator();
    annotator.state.viewport.set(['a2']);
    expect(setup(annotator).container.textContent).toBe('two');
  });

  it('follows the viewport, and changes to the visible annotations', () => {
    const annotator = createAnnotator();
    const { container } = setup(annotator);
    expect(container.textContent).toBe('');

    act(() => annotator.state.viewport.set(['a1', 'a2']));
    expect(container.textContent).toBe('one,two');

    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(container.textContent).toBe('one,changed');

    act(() => { annotator.removeAnnotation('a1') });
    expect(container.textContent).toBe('changed');

    act(() => annotator.state.viewport.set(['a3']));
    expect(container.textContent).toBe('three');
  });

  it('does not re-render if nothing visible has changed', () => {
    const annotator = createAnnotator();
    annotator.state.viewport.set(['a1']);

    const { onRender } = setup(annotator);
    onRender.mockClear();

    act(() => annotator.state.viewport.set(['a1']));
    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(onRender).not.toHaveBeenCalled();
  });

  it('debounces updates', () => {
    vi.useFakeTimers();

    const annotator = createAnnotator();
    const { container } = setup(annotator, 100);

    act(() => annotator.state.viewport.set(['a1']));
    act(() => { vi.advanceTimersByTime(99) });
    expect(container.textContent).toBe('');

    act(() => annotator.state.viewport.set(['a2']));
    act(() => { vi.advanceTimersByTime(99) });
    expect(container.textContent).toBe('');

    act(() => { vi.advanceTimersByTime(1) });
    expect(container.textContent).toBe('two');
  });

  it('stops observing when unmounted', () => {
    const annotator = createAnnotator();
    annotator.state.viewport.set(['a1']);

    const unobserve = vi.spyOn(annotator.store, 'unobserve');
    const { onRender, unmount } = setup(annotator);
    unmount();
    expect(unobserve).toHaveBeenCalled();

    onRender.mockClear();
    act(() => annotator.state.viewport.set(['a2']));
    expect(onRender).not.toHaveBeenCalled();
  });

});
