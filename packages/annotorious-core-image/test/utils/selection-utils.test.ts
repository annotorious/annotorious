// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isModalLocked, isMultiSelectClick, updateSelection } from '../../src/utils';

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

  describe('with modal select', () => {
    const shift = click({ shiftKey: true });

    it('only locks a single selected annotation', () => {
      expect(isModalLocked([], true)).toBe(false);
      expect(isModalLocked([{ id: 'a' }], true)).toBe(true);
      expect(isModalLocked([{ id: 'a' }], false)).toBe(false);
      expect(isModalLocked(selected, true)).toBe(false);
    });

    it('selects if there is no selection', () => {
      expect(updateSelection('a', click(), [], true, true)).toBe('a');
    });

    it('can add to a single selected annotation, but not replace or clear it', () => {
      const single = [{ id: 'a' }];
      expect(updateSelection('b', click(), single, true, true)).toBeUndefined();
      expect(updateSelection(undefined, click(), single, true, true)).toBeUndefined();
      expect(updateSelection('a', shift, single, true, true)).toBeUndefined();
      expect(updateSelection('b', shift, single, true, true)).toEqual(['a', 'b']);

      // Modifier keys have no effect without multi-select
      expect(updateSelection('b', shift, single, false, true)).toBeUndefined();
    });

    it('does not affect a multi-selection', () => {
      expect(updateSelection('c', click(), selected, true, true)).toBe('c');
      expect(updateSelection(undefined, click(), selected, true, true)).toEqual([]);
      expect(updateSelection('a', shift, selected, true, true)).toEqual(['b']);
    });
  });

  it('only treats modifier-clicks as multi-select clicks when enabled', () => {
    expect(isMultiSelectClick(click({ shiftKey: true }), true)).toBe(true);
    expect(isMultiSelectClick(click({ shiftKey: true }), false)).toBe(false);
    expect(isMultiSelectClick(click(), true)).toBe(false);
  });
});
