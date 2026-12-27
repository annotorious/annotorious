// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { useHover } from '../../src';
import { createAnnotation, createTestAnnotator, getComment, render, WithAnnotator } from '../fixtures';

const Probe = () => <>{getComment(useHover()) ?? 'none'}</>;

describe('useHover', () => {

  it('returns the hovered annotation, and follows changes to it', () => {
    const annotator = createTestAnnotator([createAnnotation('a1', 'one'), createAnnotation('a2', 'two')]);

    const { container } = render(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);
    expect(container.textContent).toBe('none');

    act(() => annotator.state.hover.set('a1'));
    expect(container.textContent).toBe('one');

    act(() => annotator.state.hover.set('a2'));
    expect(container.textContent).toBe('two');

    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(container.textContent).toBe('changed');

    act(() => { annotator.removeAnnotation('a2') });
    expect(container.textContent).toBe('none');
  });

});
