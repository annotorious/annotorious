import { onCleanup } from 'solid-js';

/**
 * Tracks whether the given key (as in `KeyboardEvent.key`) is currently
 * held down. Resets when the window loses focus, since the matching
 * keyup would never arrive. Must be called inside a reactive owner.
 */
export const createKeyPressed = (key: string): () => boolean => {
  let pressed = false;

  if (typeof window === 'undefined') return () => false;

  const onKeyDown = (evt: KeyboardEvent) => {
    if (evt.key === key) pressed = true;
  }

  const onKeyUp = (evt: KeyboardEvent) => {
    if (evt.key === key) pressed = false;
  }

  const onBlur = () => pressed = false;

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  onCleanup(() => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  });

  return () => pressed;
}

/** Holding this key temporarily disables snapping. **/
export const SNAP_BYPASS_KEY = 'Alt';
