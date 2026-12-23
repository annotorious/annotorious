import type { UndoStack } from '@annotorious/core';
import type { RuntimeImageAnnotation } from '@annotorious/core-image';

export interface KeyboardCommandOptions {

  /** Enables Ctrl+Z/Ctrl+Y (Cmd+Z/Cmd+Shift+Z on macOS) **/
  undoRedoKeys: boolean;

  onEscape(): void;

}

const isEditableTarget = (target: EventTarget | null) => {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;

  const editable = target.closest('input, textarea, select, [contenteditable]');
  return editable instanceof HTMLElement &&
    (editable.matches('input, textarea, select') || editable.isContentEditable);
}

/**
 * Keyboard shortcuts, active while the given container (or an element
 * inside it) has keyboard focus.
 */
export const attachKeyboardCommands = (
  container: HTMLElement,
  undoStack: Pick<UndoStack<RuntimeImageAnnotation>, 'undo' | 'redo'>,
  options: KeyboardCommandOptions
) => {
  const isMac = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac OS X');

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || isEditableTarget(event.target)) return;

    if (event.key === 'Escape') {
      options.onEscape();
      return;
    }

    if (!options.undoRedoKeys || event.altKey) return;

    const key = event.key.toLowerCase();
    if (isMac && event.metaKey && !event.ctrlKey && key === 'z') {
      event.preventDefault();
      if (event.shiftKey)
        undoStack.redo();
      else
        undoStack.undo();
    } else if (!isMac && event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'z') {
      event.preventDefault();
      undoStack.undo();
    } else if (!isMac && event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'y') {
      event.preventDefault();
      undoStack.redo();
    }
  };

  container.addEventListener('keydown', onKeyDown);

  return {
    destroy: () => container.removeEventListener('keydown', onKeyDown)
  };
};
