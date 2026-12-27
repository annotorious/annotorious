// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLifecycleEvent, type Annotation } from '../../src';
import { createAnnotation, createTestAnnotator, render, WithAnnotator } from '../fixtures';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useLifecycleEvent', () => {

  it('calls the latest callback, without re-subscribing', () => {
    const annotator = createTestAnnotator();
    const on = vi.spyOn(annotator, 'on');

    const first = vi.fn();
    const second = vi.fn();

    const Probe = (props: { onCreate(annotation: Annotation): void }) => {
      useLifecycleEvent('createAnnotation', a => props.onCreate(a));
      return null;
    }

    const { rerender, unmount } = render(<WithAnnotator annotator={annotator}><Probe onCreate={first} /></WithAnnotator>);
    rerender(<WithAnnotator annotator={annotator}><Probe onCreate={second} /></WithAnnotator>);

    const create = (id: string) => act(() => {
      annotator.store.addAnnotation(createAnnotation(id));
      vi.advanceTimersByTime(1);
    });

    create('a1');
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledExactlyOnceWith(createAnnotation('a1'));
    expect(on).toHaveBeenCalledTimes(1);

    unmount();
    create('a2');
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('supports custom annotation types (checked by tsc)', () => {
    interface CustomAnnotation { id: string, label: string }

    const Probe = () => {
      useLifecycleEvent<'updateAnnotation', CustomAnnotation>('updateAnnotation', (a, previous) => 
        console.log(a.label, previous.label));

      // @ts-expect-error `label` is not a property of the default annotation type
      useLifecycleEvent('createAnnotation', a => console.log(a.label));

      return null;
    }

    expect(() => render(<WithAnnotator annotator={createTestAnnotator()}><Probe /></WithAnnotator>)).not.toThrow();
  });

});
