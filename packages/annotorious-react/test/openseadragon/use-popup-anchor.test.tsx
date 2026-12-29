// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { usePopupAnchor, type PopupAnchor } from '../../src/openseadragon/use-popup-anchor';
import { createAnnotation, render, WithAnnotator } from '../fixtures';
import { createTestOpenSeadragonAnnotator } from './fixtures';

const setup = () => {
  const fixture = createTestOpenSeadragonAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

  const anchors: (PopupAnchor | undefined)[] = [];

  const Probe = (props: { id: string | undefined }) => {
    anchors.push(usePopupAnchor(props.id));
    return null;
  }

  const ui = (id: string | undefined) => (
    <WithAnnotator annotator={fixture.annotator}><Probe id={id} /></WithAnnotator>
  );

  return { ...fixture, ...render(ui('a1')), ui, anchors };
}

describe('usePopupAnchor', () => {

  it('returns a new anchor when the annotation moves on screen, and only then', () => {
    const { anchors, element, moveTo } = setup();

    const first = anchors.at(-1)!;
    expect(first.contextElement).toBe(element);
    expect(first.getBoundingClientRect()).toMatchObject({ x: 10, y: 20, width: 30, height: 40 });

    const renders = anchors.length;
    act(() => moveTo('a1', new DOMRect(10, 20, 30, 40)));
    expect(anchors).toHaveLength(renders);

    act(() => moveTo('a1', new DOMRect(50, 60, 30, 40)));
    expect(anchors.at(-1)).not.toBe(first);
    expect(anchors.at(-1)!.getBoundingClientRect()).toMatchObject({ x: 50, y: 60 });
  });

  it('is undefined without an ID, or if the annotation is not in the viewer', () => {
    const { anchors, moveTo, rerender, ui } = setup();

    act(() => moveTo('a1', undefined));
    expect(anchors.at(-1)).toBeUndefined();

    rerender(ui('a2'));
    expect(anchors.at(-1)).toBeDefined();

    rerender(ui(undefined));
    expect(anchors.at(-1)).toBeUndefined();
  });

  it('removes its viewer handlers', () => {
    const { handlers, unmount } = setup();
    expect(handlers.size).toBe(1);

    unmount();
    expect(handlers.size).toBe(0);
  });

});
