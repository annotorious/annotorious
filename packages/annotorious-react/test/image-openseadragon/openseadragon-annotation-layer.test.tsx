// @vitest-environment jsdom
import OpenSeadragon from 'openseadragon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenSeadragonAnnotator, type OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { Annotorious, useAnnotator, UserSelectAction } from '../../src';
import { OpenSeadragonAnnotationLayer, OpenSeadragonViewer, type ImageAnnotation } from '../../src/image-openseadragon';
import { createAnnotation, createTestAnnotator, render } from '../fixtures';

vi.mock('openseadragon', () => ({ default: vi.fn() }));

vi.mock('@annotorious/openseadragon', () => ({ createOpenSeadragonAnnotator: vi.fn() }));

vi.mock('@annotorious/core-image', () => ({ isTouch: false }));

const viewer = { destroy: vi.fn() } as unknown as OpenSeadragon.Viewer;

let annotator: OpenSeadragonAnnotator<any, any>;

beforeEach(() => {
  const base = createTestAnnotator();

  annotator = {
    ...base,
    destroy: vi.fn(base.destroy),
    setDrawingEnabled: vi.fn(),
    setDrawingMode: vi.fn(),
    setDrawingTool: vi.fn(),
    setFilter: vi.fn(),
    setModalSelect: vi.fn(),
    setStyle: vi.fn(),
    setUser: vi.fn(),
    setUserSelectAction: vi.fn(base.setUserSelectAction),
    setVisible: vi.fn()
  } as unknown as OpenSeadragonAnnotator<any, any>;

  vi.mocked(viewer.destroy).mockReset();
  vi.mocked(OpenSeadragon).mockReset().mockReturnValue(viewer);
  vi.mocked(createOpenSeadragonAnnotator).mockReset().mockReturnValue(annotator);
});

describe('<OpenSeadragonAnnotationLayer>', () => {

  it('creates an annotator on the viewer, and registers it with <Annotorious>', () => {
    let registered: unknown;

    const Toolbar = () => {
      registered = useAnnotator();
      return null;
    }

    render(
      <Annotorious>
        <Toolbar />
        <OpenSeadragonViewer viewer={viewer}>
          <OpenSeadragonAnnotationLayer multiSelect />
        </OpenSeadragonViewer>
      </Annotorious>
    );

    expect(createOpenSeadragonAnnotator).toHaveBeenCalledExactlyOnceWith(
      viewer, expect.objectContaining({ multiSelect: true }));

    expect(registered).toBe(annotator);
  });

  it('destroys the annotator before the viewer', () => {
    const { unmount } = render(
      <Annotorious>
        <OpenSeadragonViewer options={{}}>
          <OpenSeadragonAnnotationLayer />
        </OpenSeadragonViewer>
      </Annotorious>
    );

    unmount();

    expect(annotator.destroy).toHaveBeenCalledTimes(1);
    expect(viewer.destroy).toHaveBeenCalledTimes(1);
    expect(annotator.destroy).toHaveBeenCalledBefore(vi.mocked(viewer.destroy));
  });

  it('applies prop changes to the existing annotator, and resets removed props', () => {
    const ui = (isAnnotating: boolean) => (
      <Annotorious>
        <OpenSeadragonViewer viewer={viewer}>
          <OpenSeadragonAnnotationLayer 
            {...(isAnnotating ? { drawingEnabled: true, drawingMode: 'drag', modalSelect: true, userSelectAction: UserSelectAction.NONE } : {})} />
        </OpenSeadragonViewer>
      </Annotorious>
    );

    const { rerender } = render(ui(true));
    expect(annotator.setDrawingEnabled).toHaveBeenLastCalledWith(true);
    expect(annotator.setDrawingMode).toHaveBeenLastCalledWith('drag');
    expect(annotator.setModalSelect).toHaveBeenLastCalledWith(true);
    expect(annotator.setUserSelectAction).toHaveBeenLastCalledWith(UserSelectAction.NONE);

    rerender(ui(false));
    expect(annotator.setDrawingEnabled).toHaveBeenLastCalledWith(false);
    expect(annotator.setDrawingMode).toHaveBeenLastCalledWith('click');
    expect(annotator.setModalSelect).toHaveBeenLastCalledWith(false);
    expect(annotator.setUserSelectAction).toHaveBeenLastCalledWith(UserSelectAction.EDIT);

    expect(createOpenSeadragonAnnotator).toHaveBeenCalledTimes(1);
  });

  it('reports init errors to onInitError, or logs them if there is no handler', () => {
    const error = new Error('WebGL unavailable');
    vi.mocked(createOpenSeadragonAnnotator).mockImplementation(() => { throw error });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onInitError = vi.fn();

    const ui = (props: { onInitError?(error: unknown): void }) => (
      <Annotorious>
        <OpenSeadragonViewer viewer={viewer}>
          <OpenSeadragonAnnotationLayer {...props} />
        </OpenSeadragonViewer>
      </Annotorious>
    );

    render(ui({ onInitError }));
    expect(onInitError).toHaveBeenCalledExactlyOnceWith(error);
    expect(consoleError).not.toHaveBeenCalled();

    render(ui({}));
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(error);

    consoleError.mockRestore();
  });

  it('reports the annotations in the viewport, including those it loads on mount', () => {
    vi.useFakeTimers();

    // Everything is visible right away, like in a viewer that is already open
    const { store, state } = annotator;
    store.observe(() => state.viewport.set(store.getAnnotations().map(a => a.id)));

    const onViewportIntersect = vi.fn();

    const annotations = [createAnnotation('a1'), createAnnotation('a2')] as unknown as ImageAnnotation[];

    render(
      <Annotorious>
        <OpenSeadragonViewer viewer={viewer}>
          <OpenSeadragonAnnotationLayer 
            defaultAnnotations={annotations}
            onViewportIntersect={onViewportIntersect} />
        </OpenSeadragonViewer>
      </Annotorious>
    );

    vi.advanceTimersByTime(1);
    expect(onViewportIntersect).toHaveBeenCalledTimes(1);
    expect(onViewportIntersect.mock.lastCall![0].map((a: ImageAnnotation) => a.id)).toEqual(['a1', 'a2']);

    state.viewport.set(['a2']);
    vi.advanceTimersByTime(1);
    expect(onViewportIntersect.mock.lastCall![0].map((a: ImageAnnotation) => a.id)).toEqual(['a2']);

    vi.useRealTimers();
  });

  it('infers the annotation type in props (checked by tsc)', () => {
    const annotations: ImageAnnotation[] = [];

    const elements = [
      <OpenSeadragonAnnotationLayer 
        tool="polygon"
        defaultAnnotations={annotations}
        onCreateAnnotation={a => console.log(a.target.selector.geometry)} />,
      <OpenSeadragonAnnotationLayer 
        annotations={annotations}
        onAnnotationsChange={(next: ImageAnnotation[]) => console.log(next)} />
    ];

    expect(elements).toHaveLength(2);
  });

});
