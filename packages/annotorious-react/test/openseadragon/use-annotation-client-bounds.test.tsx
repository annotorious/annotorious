// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { useAnnotationClientBounds } from '../../src/openseadragon/use-annotation-client-bounds';
import { createAnnotation, render, WithAnnotator } from '../fixtures';
import { createTestOpenSeadragonAnnotator } from './fixtures';

const setup = () => {
  const fixture = createTestOpenSeadragonAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

  const values: (DOMRect | undefined)[] = [];

  const Probe = (props: { id: string | undefined }) => {
    values.push(useAnnotationClientBounds(props.id));
    return null;
  }

  const ui = (id: string | undefined) => (
    <WithAnnotator annotator={fixture.annotator}><Probe id={id} /></WithAnnotator>
  );

  return { ...fixture, ...render(ui('a1')), ui, values };
}

describe('useAnnotationClientBounds', () => {

  it('returns the current bounds, and re-renders only if they change', () => {
    const { moveTo, values } = setup();
    expect(values).toHaveLength(1);
    expect(values[0]).toMatchObject({ x: 10, y: 20, width: 30, height: 40 });

    act(() => moveTo('a1', new DOMRect(10, 20, 30, 40)));
    expect(values).toHaveLength(1);

    act(() => moveTo('a1', new DOMRect(50, 60, 30, 40)));
    expect(values).toHaveLength(2);
    expect(values[1]).toMatchObject({ x: 50, y: 60 });
  });

  it('follows ID changes without a gap', () => {
    const { moveTo, rerender, ui, values } = setup();
    act(() => moveTo('a2', new DOMRect(50, 60, 30, 40)));

    rerender(ui('a2'));
    expect(values.every(Boolean)).toBe(true);
    expect(values.at(-1)).toMatchObject({ x: 50, y: 60 });

    act(() => moveTo('a2', undefined));
    expect(values.at(-1)).toBeUndefined();

    rerender(ui(undefined));
    expect(values.at(-1)).toBeUndefined();
  });

  it('stops observing on unmount', () => {
    const { observers, unmount } = setup();
    expect(observers.size).toBe(1);

    unmount();
    expect(observers.size).toBe(0);
  });

});
