// @vitest-environment jsdom
import { act, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Origin, type Annotation, type Annotator } from '@annotorious/core';
import type { AnnotationDataProps } from '../../../src/annotation-layer-props';
import { useSyncAnnotations } from '../../../src/hooks/internal/use-sync-annotations';
import { createAnnotation, createTestAnnotator, getComment, render } from '../../fixtures';

const Layer = (props: AnnotationDataProps<Annotation> & { annotator: Annotator | undefined }) => {
  useSyncAnnotations(props.annotator, props);
  return null;
}

const getComments = (annotator: Annotator) => annotator.getAnnotations().map(getComment);

describe('useSyncAnnotations: uncontrolled', () => {

  it('loads the default annotations as soon as there is an annotator', () => {
    const annotator = createTestAnnotator();
    const defaults = [createAnnotation('a1')];

    const { rerender } = render(<Layer annotator={undefined} defaultAnnotations={defaults} />);

    rerender(<Layer annotator={annotator} defaultAnnotations={defaults} />);
    expect(annotator.getAnnotations()).toEqual(defaults);
  });

  it('keeps edits, and ignores later changes to the default annotations', () => {
    const annotator = createTestAnnotator();

    const { rerender } = render(<Layer annotator={annotator} defaultAnnotations={[createAnnotation('a1')]} />);

    act(() => { annotator.updateAnnotation(createAnnotation('a1', 'edited')) });
    rerender(<Layer annotator={annotator} defaultAnnotations={[createAnnotation('a2')]} />);

    expect(getComments(annotator)).toEqual(['edited']);
  });

  it('loads the default annotations again if the annotator is replaced', () => {
    const defaults = [createAnnotation('a1')];

    const { rerender } = render(<Layer annotator={createTestAnnotator()} defaultAnnotations={defaults} />);

    const next = createTestAnnotator();
    rerender(<Layer annotator={next} defaultAnnotations={defaults} />);

    expect(next.getAnnotations()).toEqual(defaults);
  });

  it('reports local edits until it unmounts, but not remote changes or the initial load', () => {
    const annotator = createTestAnnotator();
    const onAnnotationsChange = vi.fn();

    const { unmount } = render(
      <Layer 
        annotator={annotator} 
        defaultAnnotations={[createAnnotation('a1')]} 
        onAnnotationsChange={onAnnotationsChange} />
    );

    act(() => { annotator.store.addAnnotation(createAnnotation('a2'), Origin.REMOTE) });
    expect(onAnnotationsChange).not.toHaveBeenCalled();

    act(() => { annotator.store.addAnnotation(createAnnotation('a3')) });
    expect(onAnnotationsChange).toHaveBeenCalledExactlyOnceWith(
      [createAnnotation('a1'), createAnnotation('a2'), createAnnotation('a3')]);

    unmount();
    annotator.removeAnnotation('a1');
    expect(onAnnotationsChange).toHaveBeenCalledTimes(1);
  });

});

describe('useSyncAnnotations: controlled', () => {

  it('mirrors the annotations prop, without reporting it as a change', () => {
    const annotator = createTestAnnotator();
    const onAnnotationsChange = vi.fn();

    const ui = (...annotations: Annotation[]) => 
      <Layer annotator={annotator} annotations={annotations} onAnnotationsChange={onAnnotationsChange} />;

    const { rerender } = render(ui(createAnnotation('a1'), createAnnotation('a2')));
    expect(getComments(annotator)).toEqual(['a1', 'a2']);

    rerender(ui(createAnnotation('a2', 'changed')));
    expect(getComments(annotator)).toEqual(['changed']);

    rerender(ui());
    expect(getComments(annotator)).toEqual([]);

    expect(onAnnotationsChange).not.toHaveBeenCalled();
  });

  it('keeps local edits that the parent applies', () => {
    const annotator = createTestAnnotator();

    const Parent = () => {
      const [annotations, setAnnotations] = useState<Annotation[]>([createAnnotation('a1')]);

      return (
        <>
          <Layer annotator={annotator} annotations={annotations} onAnnotationsChange={setAnnotations} />
          {annotations.map(getComment).join(',')}
        </>
      );
    }

    const { container } = render(<Parent />);

    act(() => { annotator.updateAnnotation(createAnnotation('a1', 'edited')) });
    expect(container.textContent).toBe('edited');
    expect(getComments(annotator)).toEqual(['edited']);
  });

  it('reverts local edits that the parent does not apply', () => {
    const annotator = createTestAnnotator();
    const annotations = [createAnnotation('a1'), createAnnotation('a2')];
    const onAnnotationsChange = vi.fn();

    render(<Layer annotator={annotator} annotations={annotations} onAnnotationsChange={onAnnotationsChange} />);

    act(() => { annotator.updateAnnotation(createAnnotation('a1', 'edited')) });
    expect(getComments(annotator).sort()).toEqual(['a1', 'a2']);

    act(() => { annotator.removeAnnotation('a2') });
    expect(getComments(annotator).sort()).toEqual(['a1', 'a2']);

    act(() => { annotator.store.addAnnotation(createAnnotation('a3')) });
    expect(getComments(annotator).sort()).toEqual(['a1', 'a2']);

    // Each edit is reported once. Reverting it is not reported.
    expect(onAnnotationsChange).toHaveBeenCalledTimes(3);
  });

});
