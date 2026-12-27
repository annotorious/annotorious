// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Ignore, type Annotation } from '@annotorious/core';
import { useAnnotation, type UseAnnotationOptions } from '../../src';
import { createAnnotation, createTestAnnotator, getComment, render, WithAnnotator } from '../fixtures';

const setup = () => {
  const annotator = createTestAnnotator([createAnnotation('a1', 'one'), createAnnotation('a2', 'two')]);

  const onRender = vi.fn<(annotation: Annotation | undefined) => void>();

  // Note that this creates a new options object on every render
  const Probe = (props: { id: string, options?: UseAnnotationOptions }) => {
    const annotation = useAnnotation(props.id, props.options && { ...props.options });
    onRender(annotation);
    return <>{getComment(annotation) ?? 'none'}</>;
  }

  return { annotator, onRender, Probe };
}

describe('useAnnotation', () => {

  it('returns the annotation with the given ID', () => {
    const { annotator, Probe } = setup();

    const { container, rerender } = render(<WithAnnotator annotator={annotator}><Probe id="a1" /></WithAnnotator>);
    expect(container.textContent).toBe('one');

    rerender(<WithAnnotator annotator={annotator}><Probe id="a2" /></WithAnnotator>);
    expect(container.textContent).toBe('two');

    rerender(<WithAnnotator annotator={annotator}><Probe id="unknown" /></WithAnnotator>);
    expect(container.textContent).toBe('none');
  });

  it('re-renders only when this annotation changes', () => {
    const { annotator, onRender, Probe } = setup();

    const { container } = render(<WithAnnotator annotator={annotator}><Probe id="a1" /></WithAnnotator>);
    onRender.mockClear();

    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(onRender).not.toHaveBeenCalled();

    act(() => { annotator.updateAnnotation(createAnnotation('a1', 'changed')) });
    expect(onRender).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('changed');

    act(() => { annotator.removeAnnotation('a1') });
    expect(container.textContent).toBe('none');
  });

  it('applies the store observe options', () => {
    const { annotator, Probe } = setup();

    const { container } = render(
      <WithAnnotator annotator={annotator}><Probe id="a1" options={{ ignore: Ignore.BODY_ONLY }} /></WithAnnotator>);

    act(() => { annotator.updateAnnotation(createAnnotation('a1', 'changed')) });
    expect(container.textContent).toBe('one');
  });

  it('does not re-subscribe if inline options have the same values', () => {
    const { annotator, Probe } = setup();

    const observe = vi.spyOn(annotator.store, 'observe');

    const ui = (ignore: Ignore) => 
      <WithAnnotator annotator={annotator}><Probe id="a1" options={{ ignore }} /></WithAnnotator>;

    const { rerender } = render(ui(Ignore.BODY_ONLY));
    rerender(ui(Ignore.BODY_ONLY));
    expect(observe).toHaveBeenCalledTimes(1);

    rerender(ui(Ignore.TARGET_ONLY));
    expect(observe).toHaveBeenCalledTimes(2);
  });

});
