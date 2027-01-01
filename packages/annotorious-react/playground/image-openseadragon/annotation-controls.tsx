import { useState } from 'react';
import { CircleDot, Move, Pencil, Pentagon, RectangleHorizontal } from 'lucide-react';
import { useAnnotator } from '../../src';
import type { DrawingTool, ImageAnnotation, OpenSeadragonAnnotator } from '../../src/image-openseadragon';
import { useImages, type PlaygroundImage } from './use-images';

const TOOLS = [
  { name: 'rectangle', label: 'Rectangle', Icon: RectangleHorizontal },
  { name: 'polygon', label: 'Polygon', Icon: Pentagon },
  { name: 'point', label: 'Point', Icon: CircleDot }
] as const;

const makeAnnotations = (images: PlaygroundImage[], count: number): ImageAnnotation[] =>
  Array.from({ length: count }, () => {
    const image = images[Math.floor(Math.random() * images.length)]!;
    const { x: width, y: height } = image.tiledImage.getContentSize();
    const w = 3 + Math.random() * 50;
    const h = 3 + Math.random() * 30;
    const x = Math.random() * (width - w);
    const y = Math.random() * (height - h);

    return {
      id: crypto.randomUUID(),
      bodies: [],
      target: {
        source: image.source,
        selector: {
          type: 'RECTANGLE',
          geometry: {
            x, y, w, h,
            bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h }
          }
        }
      }
    };
  });

interface AnnotationControlsProps {

  drawingEnabled: boolean;

  tool: DrawingTool;

  onChangeDrawingEnabled(enabled: boolean): void;

  onChangeStatus(status: string): void;

  onChangeTool(tool: DrawingTool): void;

}

export const AnnotationControls = (props: AnnotationControlsProps) => {
  const { drawingEnabled, onChangeStatus } = props;

  const anno = useAnnotator<OpenSeadragonAnnotator>();

  const { images, hasSecond, isAdding, isReady, toggleSecond } = useImages(onChangeStatus);

  const [count, setCount] = useState('10000');

  const [isGenerating, setIsGenerating] = useState(false);

  const onGenerate = async () => {
    if (!anno) return;

    const n = Number(count);
    if (!Number.isInteger(n) || n < 0 || n > 500_000) {
      onChangeStatus('Enter a whole number from 0 to 500,000');
      return;
    }

    setIsGenerating(true);
    onChangeStatus('Generating…');

    // Let the browser paint the status first
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    const started = performance.now();

    try {
      anno.setAnnotations(makeAnnotations(images, n));
      onChangeStatus(`Generated ${n.toLocaleString()} in ${(performance.now() - started).toFixed(0)} ms`);
    } catch (error) {
      onChangeStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <fieldset aria-label="Annotation controls" disabled={!isReady}>
      <button
        id="move-or-draw"
        type="button"
        data-mode={drawingEnabled ? 'draw' : 'move'}
        title={`Switch to ${drawingEnabled ? 'Move' : 'Draw'}`}
        onClick={() => props.onChangeDrawingEnabled(!drawingEnabled)}>
        {drawingEnabled ? <Pencil className="icon" /> : <Move className="icon" />}
        <span>{drawingEnabled ? 'Draw' : 'Move'}</span>
      </button>

      <div className="segmented" role="radiogroup" aria-label="Drawing tool">
        {TOOLS.map(({ name, label, Icon }) => (
          <label key={name} title={label}>
            <input
              type="radio"
              name="tool"
              value={name}
              aria-label={label}
              checked={props.tool === name}
              onChange={() => props.onChangeTool(name)} />
            <Icon className="icon" />
          </label>
        ))}
      </div>

      <span className="separator" />

      <button type="button" disabled={isAdding} onClick={toggleSecond}>
        {hasSecond ? 'Remove second image' : 'Add second image'}
      </button>

      <span className="separator" />

      <input
        id="annotation-count"
        type="number"
        min="0"
        max="500000"
        step="1000"
        value={count}
        aria-label="Number of annotations to generate"
        onChange={event => setCount(event.target.value)} />

      <button type="button" disabled={isGenerating} onClick={onGenerate}>
        Generate annotations
      </button>
    </fieldset>
  );
}
