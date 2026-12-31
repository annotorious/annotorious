import { useState } from 'react';
import type OpenSeadragon from 'openseadragon';
import { Annotorious, type DrawingStyleExpression } from '../../src';
import {
  OpenSeadragonAnnotationLayer,
  OpenSeadragonAnnotationPopup,
  OpenSeadragonHoverTooltip,
  OpenSeadragonViewer,
  type DrawingTool,
  type ImageAnnotation
} from '../../src/openseadragon';
import { AnnotationControls } from './annotation-controls';
import { AnnotationPopup } from './annotation-popup';
import { AnnotationCount, FrameRate } from './footer';
import { IMAGE } from './use-images';
import { ViewerControls } from './viewer-controls';

const VIEWER_OPTIONS: OpenSeadragon.Options = {
  tileSources: IMAGE,
  crossOriginPolicy: 'Anonymous',
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false },
  minZoomLevel: 0.1,
  maxZoomLevel: 100,
  drawer: 'canvas'
};

const BASE_STYLE: DrawingStyleExpression<ImageAnnotation> = (_annotation, state) => ({
  fill: state.hovered ? 'rgba(180, 0, 60, 0.7)' : 'rgba(180, 0, 60, 0.5)',
  stroke: '#ff0000',
  strokeOpacity: 0.9,
  strokeWidth: 3
});

export const App = () => {
  const [drawingEnabled, setDrawingEnabled] = useState(false);

  const [tool, setTool] = useState<DrawingTool>('rectangle');

  const [status, setStatus] = useState('Loading image…');

  return (
    <Annotorious>
      <main>
        <section className="toolbar" aria-label="Controls">
          <AnnotationControls
            drawingEnabled={drawingEnabled}
            tool={tool}
            onChangeDrawingEnabled={setDrawingEnabled}
            onChangeStatus={setStatus}
            onChangeTool={setTool} />

          <ViewerControls onReset={() => setStatus('')} />
        </section>

        <section className="stage" aria-label="Deep zoom image viewer">
          <OpenSeadragonViewer className="viewer" options={VIEWER_OPTIONS}>
            <OpenSeadragonAnnotationLayer
              drawingEnabled={drawingEnabled}
              drawingMode="click"
              modalSelect
              multiSelect
              style={BASE_STYLE}
              tool={tool} />

            <OpenSeadragonAnnotationPopup
              arrow
              arrowProps={{ className: 'popup-arrow' }}
              popup={props => <AnnotationPopup key={props.annotation.id} {...props} />} />

            <OpenSeadragonHoverTooltip
              tooltip={({ annotation: { bodies } }) => (
                <div className="tooltip">
                  {bodies.length} {bodies.length === 1 ? 'body' : 'bodies'}
                </div>
              )} />
          </OpenSeadragonViewer>
        </section>

        <footer>
          <AnnotationCount />
          <output id="status" aria-live="polite">{status}</output>
          <FrameRate />
        </footer>
      </main>
    </Annotorious>
  );
}
