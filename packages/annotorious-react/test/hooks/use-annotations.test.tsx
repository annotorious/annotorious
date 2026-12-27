// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAnnotations } from '../../src';
import { createAnnotation, createTestAnnotator, render, WithAnnotator } from '../fixtures';

const Probe = (props: { debounce?: number }) => 
  <>{useAnnotations(props.debounce).map(a => a.id).join(',')}</>;

afterEach(() => {
  vi.useRealTimers();
});

describe('useAnnotations', () => {

  it('returns all annotations, and updates when the store changes', () => {
    const annotator = createTestAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

    const { container } = render(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);
    expect(container.textContent).toBe('a1,a2');

    act(() => annotator.addAnnotation(createAnnotation('a3')));
    expect(container.textContent).toBe('a1,a2,a3');

    act(() => { annotator.removeAnnotation('a1') });
    expect(container.textContent).toBe('a2,a3');
  });

  it('debounces updates', () => {
    vi.useFakeTimers();

    const annotator = createTestAnnotator([createAnnotation('a1')]);

    const { container } = render(<WithAnnotator annotator={annotator}><Probe debounce={100} /></WithAnnotator>);

    act(() => annotator.addAnnotation(createAnnotation('a2')));
    act(() => { vi.advanceTimersByTime(99) });
    expect(container.textContent).toBe('a1');

    act(() => { vi.advanceTimersByTime(1) });
    expect(container.textContent).toBe('a1,a2');
  });

});
