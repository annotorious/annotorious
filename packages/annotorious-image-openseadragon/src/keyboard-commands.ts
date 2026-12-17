import type { SelectionState, UndoStack } from '@annotorious/core';
import type { RuntimeImageAnnotation } from '@annotorious/core-image';

export const attachKeyboardCommands = <E>(
  container: HTMLElement,
  selection: Pick<SelectionState<RuntimeImageAnnotation, E>, 'isEmpty' | 'clear'>,
  undoStack: Pick<UndoStack<RuntimeImageAnnotation>, 'undo' | 'redo'>,
  undoRedoKeys: boolean
) => {
  const isMac = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac OS X');

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (!selection.isEmpty())
        selection.clear();
      return;
    }

    if (!undoRedoKeys || event.isComposing || event.altKey) return;

    const target = event.target;
    if (typeof Element !== 'undefined' && target instanceof Element) {
      const editable = target.closest('input, textarea, select, [contenteditable]');
      if (editable instanceof HTMLElement &&
        (editable.matches('input, textarea, select') || editable.isContentEditable))
        return;
    }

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
