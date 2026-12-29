// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import type { RuntimeAnnotation } from '@annotorious/core';
import { OpenSeadragonHoverTooltip } from '../../src/openseadragon/openseadragon-hover-tooltip';
import { createAnnotation, getComment, render, WithAnnotator } from '../fixtures';
import { createTestOpenSeadragonAnnotator } from './fixtures';

const setup = (offsets: { offsetX?: number, offsetY?: number } = {}) => {
  const fixture = createTestOpenSeadragonAnnotator([createAnnotation('a1', 'one'), createAnnotation('a2', 'two')]);
  const { annotator, element } = fixture;

  render(
    <WithAnnotator annotator={annotator}>
      <OpenSeadragonHoverTooltip<RuntimeAnnotation>
        {...offsets}
        tooltip={({ annotation }) => <span>{String(getComment(annotation))}</span>} />
    </WithAnnotator>
  );

  // jsdom has no layout: Floating UI rounds and applies the pointer position as is
  const getTransform = () => (element.firstElementChild as HTMLElement | null)?.style.transform;

  const pointer = (type: string, clientX = 0, clientY = 0) =>
    act(async () => { element.dispatchEvent(new MouseEvent(type, { clientX, clientY })) });

  const hover = (id: string | null) => act(async () => annotator.state.hover.set(id));

  return { ...fixture, getTransform, hover, pointer };
}

describe('<OpenSeadragonHoverTooltip>', () => {

  it('follows the pointer while an annotation is hovered', async () => {
    const { element, getTransform, hover, pointer } = setup();

    await pointer('pointermove', 100, 200);
    expect(element.textContent).toBe('');

    await hover('a1');
    expect(element.textContent).toBe('one');
    expect(getTransform()).toBe('translate(110px, 210px)');

    await pointer('pointermove', 120, 230);
    expect(getTransform()).toBe('translate(130px, 240px)');

    await hover(null);
    expect(element.textContent).toBe('');
  });

  it('supports an offset of 0', async () => {
    const { getTransform, hover, pointer } = setup({ offsetX: 0, offsetY: 0 });

    await pointer('pointermove', 100, 200);
    await hover('a1');
    expect(getTransform()).toBe('translate(100px, 200px)');
  });

  it('is hidden while there is a selection, or if the pointer is not over the viewer', async () => {
    const { annotator, element, hover, pointer } = setup();

    await pointer('pointermove', 100, 200);
    await hover('a1');
    await act(async () => annotator.setSelected('a2'));
    expect(element.textContent).toBe('');

    await act(async () => annotator.setSelected());
    expect(element.textContent).toBe('one');

    // Still hovered, e.g. programmatically from a list
    await pointer('pointerleave');
    expect(element.textContent).toBe('');
  });

});
