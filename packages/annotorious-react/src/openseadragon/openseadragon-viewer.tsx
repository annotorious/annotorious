import OpenSeadragon from 'openseadragon';
import { dequal } from 'dequal/lite';
import { useLatest } from '../hooks/internal/use-latest';
import { replaceTileSources, type TileSources } from './openseadragon-viewer-utils';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react';

const ViewerContext = createContext<{ viewer: OpenSeadragon.Viewer | undefined } | null>(null);

interface CreateViewerProps {

  options: Omit<OpenSeadragon.Options, 'element' | 'id'>;

  viewer?: never;

  className?: string;

  style?: CSSProperties;

  children?: ReactNode;

}

interface AdoptViewerProps {

  viewer: OpenSeadragon.Viewer;

  options?: never;

  children?: ReactNode;

}

export type OpenSeadragonViewerProps = CreateViewerProps | AdoptViewerProps;

/**
 * Provides an OpenSeadragon viewer to its children: either a viewer it creates 
 * (`options`), or an existing one (`viewer`). Whoever creates a viewer destroys it.
 */
export const OpenSeadragonViewer = (props: OpenSeadragonViewerProps) => {
  const elementRef = useRef<HTMLDivElement>(null);

  const [created, setCreated] = useState<OpenSeadragon.Viewer>();

  const adopted = props.viewer;

  const options = useLatest(props.options);

  const tileSources = props.options?.tileSources;

  const currentTileSources = useRef<TileSources>(undefined);

  useEffect(() => {
    if (adopted || !elementRef.current || !options.current) return;

    const viewer = OpenSeadragon({ ...options.current, element: elementRef.current });
    currentTileSources.current = options.current.tileSources;
    setCreated(viewer);

    return () => {
      viewer.destroy();
      setCreated(undefined);
    };
  }, [adopted, options]);

  // Apply tileSources changes to the existing viewer
  useEffect(() => {
    if (!created || dequal(currentTileSources.current, tileSources)) return;

    currentTileSources.current = tileSources;
    replaceTileSources(created, tileSources);
  }, [created, tileSources]);

  // Children render outside the viewer element
  return (
    <>
      {!adopted && (
        <div 
          ref={elementRef} 
          className={'className' in props ? props.className : undefined} 
          style={'style' in props ? props.style : undefined} />
      )}

      <ViewerContext.Provider value={{ viewer: adopted ?? created }}>
        {props.children}
      </ViewerContext.Provider>
    </>
  )
}

/**
 * Returns the vanilla OpenSeadragon viewer of the enclosing <OpenSeadragonViewer>,
 * or `undefined` while it is not yet initialized.
 */
export const useViewer = (): OpenSeadragon.Viewer | undefined => {
  const context = useContext(ViewerContext);

  if (!context)
    throw new Error('[@annotorious/react] useViewer must be used inside <OpenSeadragonViewer>');

  return context.viewer;
}
