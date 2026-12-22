import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { Annotator } from '@annotorious/core';
import { AnnotoriousProvider, useAnnotator, useHover, useSelection } from '../src';

// Minimal stand-in for a vanilla annotator: just enough for the hooks under test
const createFakeAnnotator = (hovered: string | null) => ({
  getAnnotationById: (id: string) => ({ id }),
  state: {
    hover: { current: hovered, listen: () => () => {} },
    selection: { selected: [{ id: 'a1', editable: true }], event: null, listen: () => () => {} }
  }
}) as unknown as Annotator;

describe('useAnnotator', () => {

  const Probe = () => <span>{useAnnotator() ? 'mounted' : 'empty'}</span>;

  it('returns undefined while no annotator is mounted', () => {
    const html = renderToString(<AnnotoriousProvider><Probe /></AnnotoriousProvider>);
    expect(html).toContain('empty');
  });

  it('throws outside an <AnnotoriousProvider>', () => {
    expect(() => renderToString(<Probe />)).toThrow(/AnnotoriousProvider/);
  });

});

describe('state hooks', () => {

  it('accept an explicit annotator instance, without a provider', () => {
    const anno = createFakeAnnotator('h1');

    const Probe = () => {
      const hovered = useHover<{ id: string }>(anno);
      const { selected } = useSelection(anno);
      return <span>{`${hovered?.id}/${selected.map(s => s.id).join(',')}`}</span>;
    }

    expect(renderToString(<Probe />)).toContain('h1/a1');
  });

  it('return empty values while no annotator is mounted', () => {
    const Probe = () => {
      const hovered = useHover();
      const { selected } = useSelection();
      return <span>{`${hovered === undefined}/${selected.length}`}</span>;
    }

    const html = renderToString(<AnnotoriousProvider><Probe /></AnnotoriousProvider>);
    expect(html).toContain('true/0');
  });

});
