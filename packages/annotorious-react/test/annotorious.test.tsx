// @vitest-environment jsdom
import { useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { 
  Annotorious, 
  useAnnotationState, 
  useAnnotations, 
  useAnnotator, 
  useAnnotoriousContext, 
  useHover, 
  useSelection 
} from '../src';
import { createAnnotation, createTestAnnotator, render } from './fixtures';

describe('<Annotorious>', () => {

  it('is required by hooks', () => {
    const Probe = () => <>{useAnnotator() ? 'mounted' : 'empty'}</>;
    expect(() => renderToString(<Probe />)).toThrow(/must be used inside <Annotorious>/);
  });

  it('provides an empty scope until an annotator registers, including on the server', () => {
    const Probe = () => {
      const isEmpty = 
        useAnnotator() === undefined && 
        useAnnotations().length === 0 && 
        useSelection().selected.length === 0 && 
        useHover() === undefined &&
        !useAnnotationState('a1').selected;

      return <>{isEmpty ? 'empty' : 'not empty'}</>;
    }

    const ui = <Annotorious><Probe /></Annotorious>;

    expect(renderToString(ui)).toBe('empty');
    expect(render(ui).container.textContent).toBe('empty');
  });

  it('shares the registered annotator with siblings, until it is unregistered', () => {
    const annotator = createTestAnnotator([createAnnotation('a1'), createAnnotation('a2')]);

    const Layer = () => {
      const { setAnnotator } = useAnnotoriousContext();

      useEffect(() => {
        setAnnotator(annotator);
        return () => setAnnotator(undefined);
      }, [setAnnotator]);

      return null;
    }

    const Sidebar = () => <>{useAnnotations().map(a => a.id).join(',')}</>;

    const { container, rerender } = render(<Annotorious><Sidebar /><Layer /></Annotorious>);
    expect(container.textContent).toBe('a1,a2');

    rerender(<Annotorious><Sidebar /></Annotorious>);
    expect(container.textContent).toBe('');
  });

});
