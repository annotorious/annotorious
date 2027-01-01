// @vitest-environment jsdom
import OpenSeadragon from 'openseadragon';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenSeadragonViewer, useViewer } from '../../src/image-openseadragon/openseadragon-viewer';
import { render } from '../fixtures';

vi.mock('openseadragon', () => ({ default: vi.fn() }));

const createFakeViewer = () => ({
  addTiledImage: vi.fn(),
  destroy: vi.fn(),
  viewport: { goHome: vi.fn() },
  world: { removeAll: vi.fn() }
}) as unknown as OpenSeadragon.Viewer;

let created: OpenSeadragon.Viewer;

beforeEach(() => {
  created = createFakeViewer();
  vi.mocked(OpenSeadragon).mockReset().mockReturnValue(created);
});

describe('<OpenSeadragonViewer>', () => {

  it('creates a viewer, shares it with its children, and destroys it on unmount', () => {
    let viewer: OpenSeadragon.Viewer | undefined;

    const Probe = () => {
      viewer = useViewer();
      return null;
    }

    const { container, unmount } = render(
      <OpenSeadragonViewer options={{ tileSources: 'a.dzi' }} className="viewer"><Probe /></OpenSeadragonViewer>);

    expect(OpenSeadragon).toHaveBeenCalledExactlyOnceWith({ 
      tileSources: 'a.dzi', 
      element: container.querySelector('.viewer') 
    });

    expect(viewer).toBe(created);

    unmount();
    expect(created.destroy).toHaveBeenCalledTimes(1);
  });

  it('adopts an existing viewer without destroying it', () => {
    const adopted = createFakeViewer();

    let viewer: OpenSeadragon.Viewer | undefined;

    const Probe = () => {
      viewer = useViewer();
      return null;
    }

    const { unmount } = render(<OpenSeadragonViewer viewer={adopted}><Probe /></OpenSeadragonViewer>);
    expect(OpenSeadragon).not.toHaveBeenCalled();
    expect(viewer).toBe(adopted);

    unmount();
    expect(adopted.destroy).not.toHaveBeenCalled();
  });

  it('applies changed tile sources to the existing viewer', () => {
    // Note that this creates a new array on every render
    const ui = (...tileSources: string[]) => <OpenSeadragonViewer options={{ tileSources }} />;

    const { rerender } = render(ui('a.dzi'));
    rerender(ui('a.dzi'));
    expect(created.addTiledImage).not.toHaveBeenCalled();

    rerender(ui('b.dzi'));
    expect(created.addTiledImage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tileSource: 'b.dzi' }));
    expect(OpenSeadragon).toHaveBeenCalledTimes(1);
  });

  it('is required by useViewer', () => {
    const Probe = () => <>{useViewer() ? 'viewer' : 'none'}</>;
    expect(() => renderToString(<Probe />)).toThrow(/must be used inside <OpenSeadragonViewer>/);
  });

  it('either creates or adopts a viewer (checked by tsc)', () => {
    const viewer = createFakeViewer();

    const elements = [
      // @ts-expect-error a viewer is either created (options) or adopted (viewer), never both
      <OpenSeadragonViewer options={{}} viewer={viewer} />,
      // @ts-expect-error className only applies to viewers the component creates
      <OpenSeadragonViewer viewer={viewer} className="x" />
    ];

    expect(elements).toHaveLength(2);
  });

});
