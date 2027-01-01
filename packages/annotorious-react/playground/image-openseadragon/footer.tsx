import { useEffect, useState } from 'react';
import { useAnnotator, useStoreObserver } from '../../src';

export const AnnotationCount = () => {
  const anno = useAnnotator();

  const [count, setCount] = useState(0);

  // Not using useAnnotations(), because it would re-render on every
  // edit, which is too slow for very large numbers of annotations
  useStoreObserver(({ changes: { created, deleted } }) => {
    if (anno && created.length + deleted.length > 0)
      setCount(anno.store.getAnnotations().length);
  });

  return <span>{count.toLocaleString()} annotations</span>;
}

export const FrameRate = () => {
  const [fps, setFPS] = useState<number>();

  useEffect(() => {
    let frames = 0;
    let lastReport = performance.now();

    const countFrames = () => {
      frames++;

      const now = performance.now();
      if (now - lastReport >= 1000) {
        setFPS(frames);
        frames = 0;
        lastReport = now;
      }

      request = requestAnimationFrame(countFrames);
    }

    let request = requestAnimationFrame(countFrames);

    return () => cancelAnimationFrame(request);
  }, []);

  return <span>{fps ?? '--'} fps</span>;
}
