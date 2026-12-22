import OpenSeadragon from 'openseadragon';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react';

const ViewerContext = createContext<OpenSeadragon.Viewer | undefined>(undefined);

export interface OpenSeadragonViewerProps {

  options: Omit<OpenSeadragon.Options, 'element' | 'id'>;

  className?: string;

  style?: CSSProperties;

  /** Components that need the viewer, e.g. <OpenSeadragonAnnotatorLayer> */
  children?: ReactNode;

}

/**
 * Creates an OpenSeadragon viewer, and makes it available to all children.
 */
export const OpenSeadragonViewer = (props: OpenSeadragonViewerProps) => {
  const elementRef = useRef<HTMLDivElement>(null);

  const [viewer, setViewer] = useState<OpenSeadragon.Viewer>();

  // Initial options only, for now
  const initialOptions = useRef(props.options);

  useEffect(() => {
    if (!elementRef.current) return;

    const viewer = OpenSeadragon({ ...initialOptions.current, element: elementRef.current });
    setViewer(viewer);

    return () => {
      viewer.destroy();
      setViewer(undefined);
    };
  }, []);

  // TODO: react to option changes (tileSources etc.)

  // Children render outside the viewer element, which OpenSeadragon manages.
  // (Components that need to render into the viewer should use a portal.)
  return (
    <>
      <div ref={elementRef} className={props.className} style={props.style} />
      
      <ViewerContext.Provider value={viewer}>
        {props.children}
      </ViewerContext.Provider>
    </>
  );
}

/**
 * Returns the vanilla OpenSeadragon viewer, or `undefined` while it is
 * not yet initialized. Only available inside <OpenSeadragonViewer>.
 */
export const useViewer = () => useContext(ViewerContext);
