import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { UserSelectAction, type Annotator } from '@annotorious/core';
import { AnnotoriousContext } from '../src/internal/annotorious-context';
import { 
  Annotorious, 
  useAnnotation, 
  useAnnotationState,
  useAnnotations, 
  useAnnotator, 
  useHover, 
  useSelection 
} from '../src';
import { createFakeAnnotator } from './fixtures';

// Server rendering runs no effects: inject the annotator into the context directly
const WithAnnotator = (props: { annotator: Annotator, children: ReactNode }) => (
  <AnnotoriousContext.Provider value={{ annotator: props.annotator, setAnnotator: () => {} }}>
    {props.children}
  </AnnotoriousContext.Provider>
);

describe('<Annotorious>', () => {

  it('is required by hooks', () => {
    const Probe = () => <span>{useAnnotator() ? 'mounted' : 'empty'}</span>;
    expect(() => renderToString(<Probe />)).toThrow(/must be used inside <Annotorious>/);
  });

  it('provides an empty scope until an annotator registers', () => {
    const Probe = () => {
      const anno = useAnnotator();
      const annotations = useAnnotations();
      const { selected } = useSelection();
      const hovered = useHover();
      return <span>{`${anno === undefined}/${annotations.length}/${selected.length}/${hovered === undefined}`}</span>;
    }

    expect(renderToString(<Annotorious><Probe /></Annotorious>)).toContain('true/0/0/true');
  });

});

describe('state hooks', () => {

  const annotator = createFakeAnnotator({
    annotations: [{ id: 'a1', label: 'one' }, { id: 'a2', label: 'two' }],
    selected: [{ id: 'a2', editable: true }],
    hovered: 'a1'
  });

  it('useAnnotator returns the scope\'s annotator', () => {
    const Probe = () => <span>{useAnnotator() === annotator ? 'same' : 'other'}</span>;
    expect(renderToString(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>)).toContain('same');
  });

  it('useAnnotations returns all annotations', () => {
    const Probe = () => <span>{useAnnotations<{ id: string }>().map(a => a.id).join(',')}</span>;
    expect(renderToString(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>)).toContain('a1,a2');
  });

  it('useAnnotation returns a single annotation by ID', () => {
    const Probe = () => <span>{useAnnotation<{ label: string }>('a2', { scope: 'annotations' })?.label}</span>;
    expect(renderToString(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>)).toContain('two');
  });

  it('useSelection resolves selected IDs to annotations', () => {
    const Probe = () => {
      const { selected } = useSelection<{ label: string }>();
      const { previous } = useSelection();
      return <span>{`${selected.map(s => `${s.annotation.label}:${s.editable}`).join(',')}/${previous.length}`}</span>;
    }

    expect(renderToString(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>)).toContain('two:true/0');
  });

  it('useHover resolves the hovered annotation', () => {
    const Probe = () => <span>{useHover<{ label: string }>()?.label}</span>;
    expect(renderToString(<WithAnnotator annotator={annotator}><Probe /></WithAnnotator>)).toContain('one');
  });


});

describe('useAnnotationState', () => {

  const annotator = createFakeAnnotator({
    annotations: [{ id: 'a1' }, { id: 'a2' }],
    selected: [{ id: 'a1', editable: true }],
    hovered: 'a2',
    selectActions: { a2: UserSelectAction.NONE },
    custom: { a2: { highlighted: true } }
  });

  const Probe = (props: { id: string }) => {
    const { selected, hovered, selectAction, custom } = useAnnotationState<{ highlighted: boolean }>(props.id);
    return <span>{`${selected}/${hovered}/${selectAction}/${custom?.highlighted ?? '-'}`}</span>;
  }

  it('combines annotation state and the evaluated select action', () => {
    const render = (id: string) => 
      renderToString(<WithAnnotator annotator={annotator}><Probe id={id} /></WithAnnotator>);

    expect(render('a1')).toContain('true/false/EDIT/-');
    expect(render('a2')).toContain('false/true/NONE/true');
  });

  it('treats unknown annotations as inert', () => {
    const html = renderToString(<WithAnnotator annotator={annotator}><Probe id="unknown" /></WithAnnotator>);
    expect(html).toContain('false/false/NONE/-');
  });

});
