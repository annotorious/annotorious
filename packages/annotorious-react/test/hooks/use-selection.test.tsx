// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { useSelection, type ResolvedSelection } from '../../src';
import { createAnnotation, createTestAnnotator, getComment, render, WithAnnotator } from '../fixtures';

const setup = () => {
  const annotator = createTestAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

  let current: ResolvedSelection;

  const Probe = () => {
    current = useSelection();
    return null;
  }

  render(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);

  return { 
    annotator, 
    getSelection: () => current,
    getIds: () => ({
      selected: current.selected.map(s => s.annotation.id),
      previous: current.previous.map(s => s.annotation.id)
    })
  };
}

describe('useSelection', () => {

  it('resolves the selection to annotations', () => {
    const { annotator, getSelection } = setup();
    expect(getSelection()).toEqual({ selected: [], previous: [] });

    act(() => annotator.setSelected('a1', false));
    expect(getSelection().selected).toEqual([{ annotation: createAnnotation('a1'), editable: false }]);
  });

  it('returns the selection before the most recent selection change', () => {
    const { annotator, getSelection, getIds } = setup();

    act(() => annotator.setSelected('a1'));
    expect(getIds()).toEqual({ selected: ['a1'], previous: [] });

    act(() => annotator.setSelected('a2'));
    expect(getIds()).toEqual({ selected: ['a2'], previous: ['a1'] });

    // An update to the selected annotation is not a selection change
    act(() => { annotator.updateAnnotation(createAnnotation('a2', 'changed')) });
    expect(getComment(getSelection().selected[0]?.annotation)).toBe('changed');
    expect(getIds()).toEqual({ selected: ['a2'], previous: ['a1'] });

    act(() => annotator.cancelSelected());
    expect(getIds()).toEqual({ selected: [], previous: ['a2'] });
  });

});
