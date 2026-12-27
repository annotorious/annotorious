// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useAnnotationState, UserSelectAction, type AnnotationStateWithAction } from '../../src';
import { createAnnotation, createTestAnnotator, render, WithAnnotator } from '../fixtures';

const setup = (id: string) => {
  const annotator = createTestAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

  const onRender = vi.fn<(state: AnnotationStateWithAction) => void>();

  const Probe = () => {
    onRender(useAnnotationState(id));
    return null;
  }

  render(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>);

  return { annotator, onRender };
}

const DEFAULT_STATE = { selected: false, hovered: false, selectAction: UserSelectAction.EDIT };

describe('useAnnotationState', () => {

  it('combines selection, hover and custom state', () => {
    const { annotator, onRender } = setup('a1');
    expect(onRender).toHaveBeenLastCalledWith(DEFAULT_STATE);

    act(() => annotator.setSelected('a1'));
    expect(onRender).toHaveBeenLastCalledWith({ ...DEFAULT_STATE, selected: true });

    act(() => annotator.state.hover.set('a1'));
    expect(onRender).toHaveBeenLastCalledWith({ ...DEFAULT_STATE, selected: true, hovered: true });

    act(() => annotator.state.custom.set('a1', 'highlighted'));
    expect(onRender).toHaveBeenLastCalledWith({ 
      ...DEFAULT_STATE, selected: true, hovered: true, custom: 'highlighted' 
    });
  });

  it('evaluates the current userSelectAction', () => {
    const { annotator, onRender } = setup('a1');

    act(() => annotator.setUserSelectAction(a => 
      a.id === 'a1' ? UserSelectAction.NONE : UserSelectAction.EDIT));

    expect(onRender).toHaveBeenLastCalledWith({ ...DEFAULT_STATE, selectAction: UserSelectAction.NONE });
  });

  it('does not re-render when the state of other annotations changes', () => {
    const { annotator, onRender } = setup('a1');
    onRender.mockClear();

    act(() => {
      annotator.setSelected('a2');
      annotator.state.hover.set('a2');
      annotator.state.custom.set('a2', 'highlighted');
    });

    expect(onRender).not.toHaveBeenCalled();
  });

  it('treats unknown annotations as inert', () => {
    const { onRender } = setup('unknown');
    expect(onRender).toHaveBeenLastCalledWith({ ...DEFAULT_STATE, selectAction: UserSelectAction.NONE });
  });

});
