// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isMultiSelectClick, updateSelection } from '../../src/utils';

const click = (modifiers: Partial<Pick<PointerEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>> = {}) =>
  new PointerEvent('pointerup', modifiers);

describe('updateSelection', () => {
  const selected = [{ id: 'a' }, { id: 'b' }];

  it('replaces the selection on plain click', () => {
    expect(updateSelection('c', click(), selected, true)).toBe('c');
    expect(updateSelection('a', click({ shiftKey: true }), selected, false)).toBe('a');
  });

  it('clears the selection on a plain click on empty space', () => {
    expect(updateSelection(undefined, click(), selected, true)).toEqual([]);
  });

  it('leaves the selection as-is on a modifier-click on empty space', () => {
    expect(updateSelection(undefined, click({ metaKey: true }), selected, true)).toBeUndefined();
  });

  it('toggles annotations on modifier-click with multi-select enabled', () => {
    expect(updateSelection('c', click({ shiftKey: true }), selected, true)).toEqual(['a', 'b', 'c']);
    expect(updateSelection('a', click({ ctrlKey: true }), selected, true)).toEqual(['b']);
  });

  it('only treats modifier-clicks as multi-select clicks when enabled', () => {
    expect(isMultiSelectClick(click({ shiftKey: true }), true)).toBe(true);
    expect(isMultiSelectClick(click({ shiftKey: true }), false)).toBe(false);
    expect(isMultiSelectClick(click(), true)).toBe(false);
  });
});
