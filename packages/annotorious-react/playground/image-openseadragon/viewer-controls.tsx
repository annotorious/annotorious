import { useEffect, useState } from 'react';
import { RotateCcw, RotateCw, TrianglesCenterlineDashedVertical } from 'lucide-react';
import { useAnnotator } from '../../src';
import type { OpenSeadragonAnnotator } from '../../src/image-openseadragon';
import { fitImages } from './use-images';

// Normalize to (-180, 180] for display
const normalizeDegrees = (degrees: number) => {
  const d = ((degrees % 360) + 360) % 360;
  return Math.round(d > 180 ? d - 360 : d);
}

export const ViewerControls = (props: { onReset(): void }) => {
  const anno = useAnnotator<OpenSeadragonAnnotator>();

  const viewer = anno?.viewer;

  const [isOpen, setIsOpen] = useState(false);

  const [degrees, setDegrees] = useState(0);

  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!viewer) return;

    const onOpen = () => setIsOpen(true);

    const onChange = () => {
      setDegrees(normalizeDegrees(viewer.viewport.getRotation()));
      setFlipped(viewer.viewport.getFlip());
    }

    viewer.addHandler('open', onOpen);
    viewer.addHandler('rotate', onChange);
    viewer.addHandler('flip', onChange);

    if (viewer.isOpen()) onOpen();

    return () => {
      viewer.removeHandler('open', onOpen);
      viewer.removeHandler('rotate', onChange);
      viewer.removeHandler('flip', onChange);
      setIsOpen(false);
    };
  }, [viewer]);

  const rotateBy = (delta: number) =>
    viewer?.viewport.setRotation(viewer.viewport.getRotation() + delta);

  const onReset = () => {
    if (!anno || !viewer) return;

    anno.cancelDrawing();
    anno.clearAnnotations();

    viewer.viewport.setFlip(false);
    viewer.viewport.setRotation(0, true);
    fitImages(viewer);

    props.onReset();
  }

  return (
    <fieldset aria-label="Viewer controls" disabled={!isOpen}>
      <button
        className="icon-only"
        type="button"
        title="Rotate 90° counter-clockwise"
        aria-label="Rotate 90° counter-clockwise"
        onClick={() => rotateBy(-90)}>
        <RotateCcw className="icon" />
      </button>

      <button
        className="icon-only"
        type="button"
        title="Rotate 90° clockwise"
        aria-label="Rotate 90° clockwise"
        onClick={() => rotateBy(90)}>
        <RotateCw className="icon" />
      </button>

      <input
        id="rotation"
        type="range"
        min="-180"
        max="180"
        step="1"
        value={degrees}
        title="Free rotation"
        aria-label="Rotation"
        onChange={event => viewer?.viewport.setRotation(Number(event.target.value), true)} />

      <output id="rotation-value" htmlFor="rotation">{degrees}°</output>

      <span className="separator" />

      <button
        id="flip"
        className="icon-only"
        type="button"
        title="Flip horizontally"
        aria-label="Flip horizontally"
        aria-pressed={flipped}
        onClick={() => viewer?.viewport.toggleFlip()}>
        <TrianglesCenterlineDashedVertical className="icon" />
      </button>

      <button type="button" title="Reset view and clear all annotations" onClick={onReset}>
        Reset
      </button>
    </fieldset>
  );
}
