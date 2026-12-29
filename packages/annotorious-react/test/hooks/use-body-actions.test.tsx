// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBodyActions, type BodyActions } from '../../src';
import { createAnnotation, createTestAnnotator, render, WithAnnotator } from '../fixtures';

const ISO_DATE = expect.stringMatching(/^\d{4}-.*Z$/);

const setup = (id: string | undefined = 'a1') => {
  const annotator = {
    ...createTestAnnotator([createAnnotation('a1', 'one'), createAnnotation('a2', 'two')]),
    getUser: () => ({ id: 'me' })
  };

  const results: BodyActions[] = [];

  const Probe = (props: { id: string | undefined }) => {
    results.push(useBodyActions(props.id));
    return null;
  }

  const ui = (id: string | undefined) => (
    <WithAnnotator annotator={annotator}><Probe id={id} /></WithAnnotator>
  );

  const { rerender } = render(ui(id));

  return {
    getActions: () => results.at(-1)!,
    getBodies: (id = 'a1') => annotator.store.getAnnotation(id)!.bodies,
    rerender: (id: string | undefined) => rerender(ui(id)),
    results
  };
}

describe('useBodyActions', () => {

  afterEach(() => { vi.restoreAllMocks(); });

  it('adds, updates and deletes bodies as the current user', () => {
    const { getActions, getBodies } = setup();

    getActions().addBody({ purpose: 'tagging', value: 'tag' });

    const added = getBodies()[1]!;
    expect(added).toEqual({
      id: expect.any(String),
      annotationId: 'a1',
      purpose: 'tagging',
      value: 'tag',
      creator: { id: 'me' },
      created: ISO_DATE
    });

    getActions().updateBody(added.id, { value: 'changed' });
    expect(getBodies()[1]).toEqual({
      ...added,
      value: 'changed',
      modifiedBy: { id: 'me' },
      modified: ISO_DATE
    });

    getActions().deleteBody(added.id);
    expect(getBodies().map(b => b.value)).toEqual(['one']);
  });

  it('returns stable functions until the annotation ID changes', () => {
    const { rerender, results } = setup();

    rerender('a1');
    expect(results).toHaveLength(2);
    expect(results[1]).toBe(results[0]);

    rerender('a2');
    expect(results.at(-1)).not.toBe(results[0]);
  });

  it('only warns if the annotation or body does not exist', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { getActions, getBodies, rerender } = setup();

    // Belongs to a different annotation
    getActions().updateBody('a2-body', { value: 'changed' });
    getActions().deleteBody('a2-body');
    expect(getBodies('a2').map(b => b.value)).toEqual(['two']);
    expect(warn).toHaveBeenCalledTimes(2);

    rerender('missing');
    getActions().addBody({ value: 'new' });
    expect(warn).toHaveBeenCalledTimes(3);

    rerender(undefined);
    getActions().addBody({ value: 'new' });
    getActions().deleteBody('a1-body');
    expect(getBodies().map(b => b.value)).toEqual(['one']);
    expect(warn).toHaveBeenCalledTimes(5);
  });

});
