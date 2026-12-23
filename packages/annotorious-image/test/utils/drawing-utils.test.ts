import { describe, expect, it } from 'vitest';
import type { RegisteredTool } from '@annotorious/core-image';
import { resolveDrawingMode } from '../../src/utils';

const tool = (opts?: Record<string, unknown>): RegisteredTool => ({
  component: () => null,
  ...(opts ? { opts } : {})
});

describe('resolveDrawingMode', () => {
  it('uses the preferred mode by default', () => {
    expect(resolveDrawingMode(undefined, 'click')).toBe('click');
    expect(resolveDrawingMode(tool(), 'drag')).toBe('drag');
    expect(resolveDrawingMode(tool({ other: true }), 'drag')).toBe('drag');
  });

  it('lets tools enforce a valid drawing mode', () => {
    expect(resolveDrawingMode(tool({ drawingMode: 'drag' }), 'click')).toBe('drag');
    expect(resolveDrawingMode(tool({ drawingMode: 'nonsense' }), 'click')).toBe('click');
  });
});
