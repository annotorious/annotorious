import { useState } from 'react';
import { CircleDot, Pentagon, RectangleHorizontal } from 'lucide-react';
import { Annotorious, useAnnotations } from '../../src';
import {
  ImageAnnotationLayer,
  ImagePopup,
  ImageTooltip,
  type DrawingTool,
  type ImageAnnotation
} from '../../src/image';
import { AnnotationPopup } from '../image-openseadragon/annotation-popup';
import IMAGE from '../../../annotorious-image/playground/hallstatt-640px.jpg';

const IMAGE_WIDTH = 640;

const TOOLS = [
  { name: 'rectangle', label: 'Rectangle', Icon: RectangleHorizontal },
  { name: 'polygon', label: 'Polygon', Icon: Pentagon },
  { name: 'point', label: 'Point', Icon: CircleDot }
] as const;

const ANNOTATIONS: ImageAnnotation[] = [{
  id: 'church-tower',
  bodies: [{ id: 'church-tower-comment', purpose: 'commenting', value: 'Church tower' }],
  target: {
    selector: {
      type: 'RECTANGLE',
      geometry: { x: 178, y: 22, w: 58, h: 263, bounds: { minX: 178, minY: 22, maxX: 236, maxY: 285 } }
    }
  }
}];

const AnnotationCount = () => {
  const { length } = useAnnotations();
  return <span>{length} {length === 1 ? 'annotation' : 'annotations'}</span>;
}

export const App = () => {
  const [mounted, setMounted] = useState(true);

  const [scale, setScale] = useState(1);

  const [tool, setTool] = useState<DrawingTool>('rectangle');

  const [visible, setVisible] = useState(true);

  return (
    <Annotorious>
      <main>
        <section className="toolbar" aria-label="Controls">
          <fieldset aria-label="Annotation controls">
            <div className="segmented" role="radiogroup" aria-label="Drawing tool">
              {TOOLS.map(({ name, label, Icon }) => (
                <label key={name} title={label}>
                  <input
                    type="radio"
                    name="tool"
                    value={name}
                    aria-label={label}
                    checked={tool === name}
                    onChange={() => setTool(name)} />
                  <Icon className="icon" />
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset aria-label="View controls">
            <button id="visible" type="button" onClick={() => setVisible(visible => !visible)}>
              {visible ? 'Hide annotations' : 'Show annotations'}
            </button>

            <button id="mounted" type="button" onClick={() => setMounted(mounted => !mounted)}>
              {mounted ? 'Unmount' : 'Mount'}
            </button>

            <input
              id="size"
              type="range"
              min="0.2"
              max="2"
              step="0.05"
              value={scale}
              aria-label="Image size"
              onChange={event => setScale(Number(event.target.value))} />

            <output id="size-value" htmlFor="size">{Math.round(scale * 100)}%</output>
          </fieldset>
        </section>

        <section className="stage" aria-label="Image annotation area">
          {mounted && (
            <ImageAnnotationLayer
              containerClassName="image"
              defaultAnnotations={ANNOTATIONS}
              tool={tool}
              visible={visible}>
              <img src={IMAGE} alt="Hallstatt, Austria" width={IMAGE_WIDTH * scale} />
            </ImageAnnotationLayer>
          )}

          <ImagePopup
            arrow
            arrowProps={{ className: 'popup-arrow' }}
            popup={props => <AnnotationPopup key={props.annotation.id} {...props} />} />

          <ImageTooltip
            tooltip={({ annotation: { bodies } }) => (
              <div className="tooltip">
                {bodies.length} {bodies.length === 1 ? 'body' : 'bodies'}
              </div>
            )} />
        </section>

        <footer>
          <AnnotationCount />
        </footer>
      </main>
    </Annotorious>
  );
}
