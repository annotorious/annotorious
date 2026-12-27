// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Annotator } from '@annotorious/core';
import { useAnnotator } from '../../src';
import { createTestAnnotator, render, WithAnnotator } from '../fixtures';

describe('useAnnotator', () => {

  it('returns the annotator of the scope, or undefined while there is none', () => {
    const annotator = createTestAnnotator();

    const onRender = vi.fn<(annotator: Annotator | undefined) => void>();

    const Probe = () => {
      onRender(useAnnotator());
      return null;
    }

    const { rerender } = render(<WithAnnotator annotator={undefined}><Probe /></WithAnnotator>);
    expect(onRender).toHaveBeenLastCalledWith(undefined);

    rerender(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);
    expect(onRender.mock.lastCall?.[0]).toBe(annotator);
  });

});
