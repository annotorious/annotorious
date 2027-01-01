// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ImageTooltip } from '../../src/image';
import { createAnnotation, createTestImageAnnotator, render, WithAnnotator } from '../fixtures';

// Shares its implementation with <OpenSeadragonTooltip>, see tests there
describe('<ImageTooltip>', () => {

  it('follows the pointer while an annotation is hovered', async () => {
    const { annotator, element } = createTestImageAnnotator([createAnnotation('a1')]);

    render(
      <WithAnnotator annotator={annotator}>
        <ImageTooltip tooltip={({ annotation }) => <b>{annotation.id}</b>} />
      </WithAnnotator>
    );

    await act(async () => { element.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, clientY: 200 })) });
    expect(element.textContent).toBe('');

    await act(async () => annotator.state.hover.set('a1'));
    expect(element.textContent).toBe('a1');
    expect((element.firstElementChild as HTMLElement).style.transform).toBe('translate(110px, 210px)');
  });

});
