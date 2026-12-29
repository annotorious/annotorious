// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import type { AnnotationBody, RuntimeAnnotation } from '@annotorious/core';
import type { PopupProps } from '../../src';
import { OpenSeadragonAnnotationPopup } from '../../src/openseadragon/openseadragon-annotation-popup';
import { createAnnotation, getComment, render, WithAnnotator } from '../fixtures';
import { createTestOpenSeadragonAnnotator } from './fixtures';

const setup = () => {
  const fixture = createTestOpenSeadragonAnnotator([createAnnotation('a1', 'one'), createAnnotation('a2', 'two')]);

  let current: PopupProps<RuntimeAnnotation> | undefined;

  const { unmount } = render(
    <WithAnnotator annotator={fixture.annotator}>
      <OpenSeadragonAnnotationPopup 
        arrow
        popup={(props: PopupProps<RuntimeAnnotation>) => {
          current = props;
          return <span>{props.annotation.bodies.map(b => b.value).join(',')}</span>;
        }} />
    </WithAnnotator>
  );

  const getPopup = () => fixture.element.querySelector('.a9s-popup');

  // Flushes Floating UI's async position updates
  const select = (arg?: string | string[], editable?: boolean) => 
    act(async () => fixture.annotator.setSelected(arg, editable));

  return { ...fixture, getPopup, getProps: () => current!, select, unmount };
}

describe('<OpenSeadragonAnnotationPopup>', () => {

  it('shows the selected annotation inside the viewer element', async () => {
    const { annotator, getPopup, getProps, moveTo, select } = setup();
    expect(getPopup()).toBeNull();

    await select('a1', true);
    expect(getPopup()?.textContent).toBe('one');
    expect(getPopup()?.querySelector('svg')).not.toBeNull();
    expect(getProps().editable).toBe(true);

    await act(async () => { annotator.updateAnnotation(createAnnotation('a1', 'changed')) });
    expect(getPopup()?.textContent).toBe('changed');

    await select('a2');
    expect(getPopup()?.textContent).toBe('two');

    // Image removed from the viewer
    await act(async () => moveTo('a2', undefined));
    expect(getPopup()).toBeNull();
  });

  it('is hidden if multiple annotations are selected', async () => {
    const { getPopup, select } = setup();

    await select(['a1', 'a2']);
    expect(getPopup()).toBeNull();

    await select('a2');
    expect(getPopup()?.textContent).toBe('two');
  });

  it('creates, updates and deletes bodies as the current user', async () => {
    const { annotator, getProps, select } = setup();
    await select('a1');

    const getBodies = () => (annotator.getAnnotationById('a1') as RuntimeAnnotation).bodies;

    await act(async () => getProps().onCreateBody({ purpose: 'tagging', value: 'tag' }));

    const created = getBodies()[1]!;
    expect(created).toEqual({
      id: expect.any(String),
      annotationId: 'a1',
      purpose: 'tagging',
      value: 'tag',
      creator: { id: 'me' },
      created: expect.stringMatching(/^\d{4}-.*Z$/)
    });

    await act(async () => getProps().onUpdateBody(created, { value: 'changed' }));

    const expected: AnnotationBody = {
      ...created,
      value: 'changed',
      modifiedBy: { id: 'me' },
      modified: expect.stringMatching(/^\d{4}-.*Z$/)
    };
    expect(getBodies()[1]).toEqual(expected);

    await act(async () => getProps().onDeleteBody(created.id));
    expect(getComment(annotator.getAnnotationById('a1'))).toBe('one');
    expect(getBodies()).toHaveLength(1);
  });

  it('defaults to image annotations (checked by tsc)', () => {
    const element = (
      <OpenSeadragonAnnotationPopup 
        arrowProps={{ fill: 'white', padding: 10 }}
        placement="top" 
        popup={({ annotation }) => annotation.target.selector.type} />
    );

    expect(element).toBeDefined();
  });

});
