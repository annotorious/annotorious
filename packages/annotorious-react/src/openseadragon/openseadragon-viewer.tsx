import OpenSeadragon from 'openseadragon';
import { dequal } from 'dequal/lite';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react';
import { useCreateOnlyProps } from '../hooks/internal/use-create-only-props';
import { useDeepStable } from '../hooks/internal/use-deep-stable';
import { useLatest } from '../hooks/internal/use-latest';
import { replaceTileSources, type TileSources } from './internal/replace-tile-sources';

const ViewerContext = createContext<{ viewer: OpenSeadragon.Viewer | undefined } | null>(null);

interface CreateViewerProps {

  /** 
   * Creates a viewer with these options, and destroys it on unmount. Changes to
   * `tileSources` are applied to the existing viewer. All other options apply
   * on mount only: to re-create the viewer, change the component's `key`.
   */
  options: Omit<OpenSeadragon.Options, 'element' | 'id'>;

  viewer?: never;

  className?: string;

  style?: CSSProperties;

  /** Components that need the viewer, e.g. <OpenSeadragonAnnotationLayer> */
  children?: ReactNode;

}

interface AdoptViewerProps {

  /** Adopts an existing viewer. The viewer is never destroyed by this component. */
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

  const { tileSources, ...otherOptions }: CreateViewerProps['options'] = props.options ?? {};

  useCreateOnlyProps('OpenSeadragonViewer', { 'options (except tileSources)': otherOptions });

  // The tile sources currently open in the viewer
  const openTileSources = useRef<TileSources>(undefined);

  useEffect(() => {
    if (adopted || !elementRef.current || !options.current) return;

    const viewer = OpenSeadragon({ ...options.current, element: elementRef.current });
    openTileSources.current = options.current.tileSources;
    setCreated(viewer);

    return () => {
      viewer.destroy();
      setCreated(undefined);
    };
  }, [adopted, options]);

  // Apply tileSources changes to the existing viewer
  const stableTileSources = useDeepStable(tileSources);

  useEffect(() => {
    if (!created || dequal(openTileSources.current, stableTileSources)) return;

    openTileSources.current = stableTileSources;
    replaceTileSources(created, stableTileSources);
  }, [created, stableTileSources]);

  // Children render outside the viewer element, which OpenSeadragon manages.
  // (Components that need to render into the viewer should use a portal.)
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
  );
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
