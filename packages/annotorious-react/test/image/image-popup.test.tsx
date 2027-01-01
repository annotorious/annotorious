// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ImagePopup } from '../../src/image';
import { createAnnotation, createTestImageAnnotator, render, WithAnnotator } from '../fixtures';

// Shares its implementation with <OpenSeadragonPopup>, see tests there
describe('<ImagePopup>', () => {

  it('shows the selected annotation, and may be wider than the image', async () => {
    const { annotator, element } = createTestImageAnnotator([createAnnotation('a1')]);

    render(
      <WithAnnotator annotator={annotator}>
        <ImagePopup popup={({ annotation }) => <b>{annotation.id}</b>} />
      </WithAnnotator>
    );

    expect(element.querySelector('.a9s-popup')).toBeNull();

    await act(async () => annotator.setSelected('a1'));
    const popup = element.querySelector<HTMLElement>('.a9s-popup');
    expect(popup?.textContent).toBe('a1');
    expect(popup?.style.width).toBe('max-content');
  });

  it('defaults to image annotations (checked by tsc)', () => {
    const element = <ImagePopup popup={({ annotation }) => annotation.target.selector.type} />;
    expect(element).toBeDefined();
  });

});
