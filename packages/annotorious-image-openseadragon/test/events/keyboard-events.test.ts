import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachKeyboardEvents } from '../../src/events/keyboard-events';

class EditableElement {

  constructor(
    readonly isContentEditable: boolean,
    private readonly isFormField: boolean
  ) {}

  closest() { return this; }

  matches() { return this.isFormField; }

}

const keydown = (
  element: EventTarget,
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean } = {},
  target?: EditableElement
) => {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key, ...modifiers });
  if (target)
    Object.defineProperty(event, 'target', { value: target });
  element.dispatchEvent(event);
  return event;
};

const setup = (userAgent: string, undoRedoKeys = true) => {
  vi.stubGlobal('navigator', { userAgent });
  vi.stubGlobal('Element', EditableElement);
  vi.stubGlobal('HTMLElement', EditableElement);
  const viewer = new EventTarget();
  const selection = { isEmpty: vi.fn(() => false), clear: vi.fn() };
  const undoStack = { undo: vi.fn(), redo: vi.fn() };
  const keyboard = attachKeyboardEvents(viewer as HTMLElement, selection, undoStack, undoRedoKeys);
  return { viewer, selection, undoStack, keyboard };
};

afterEach(() => vi.unstubAllGlobals());

describe('keyboard commands', () => {
  it('handles Ctrl+Z and Ctrl+Y only on the viewer and removes its listener', () => {
    const { viewer, undoStack, keyboard } = setup('Windows');

    expect(keydown(viewer, 'z', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(keydown(viewer, 'y', { ctrlKey: true }).defaultPrevented).toBe(true);
    keydown(new EventTarget(), 'z', { ctrlKey: true });
    keydown(viewer, 'z', { ctrlKey: true, altKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();
    expect(undoStack.redo).toHaveBeenCalledOnce();

    keyboard.destroy();
    expect(keydown(viewer, 'z', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(undoStack.undo).toHaveBeenCalledOnce();
  });

  it('handles Cmd+Z and Cmd+Shift+Z on macOS', () => {
    const { viewer, undoStack, keyboard } = setup('Mac OS X');

    keydown(viewer, 'z', { metaKey: true });
    keydown(viewer, 'Z', { metaKey: true, shiftKey: true });
    keydown(viewer, 'z', { ctrlKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();
    expect(undoStack.redo).toHaveBeenCalledOnce();
    keyboard.destroy();
  });

  it('leaves undo and redo to editable fields', () => {
    const { viewer, undoStack, keyboard } = setup('Windows');

    expect(keydown(viewer, 'z', { ctrlKey: true }, new EditableElement(false, true)).defaultPrevented).toBe(false);
    expect(keydown(viewer, 'y', { ctrlKey: true }, new EditableElement(true, false)).defaultPrevented).toBe(false);
    expect(undoStack.undo).not.toHaveBeenCalled();
    expect(undoStack.redo).not.toHaveBeenCalled();
    keyboard.destroy();
  });

  it('keeps Escape enabled when undo/redo shortcuts are disabled', () => {
    const { viewer, selection, undoStack, keyboard } = setup('Windows', false);

    expect(keydown(viewer, 'z', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(undoStack.undo).not.toHaveBeenCalled();
    keydown(viewer, 'Escape');
    expect(selection.clear).toHaveBeenCalledOnce();
    selection.isEmpty.mockReturnValue(true);
    keydown(viewer, 'Escape');
    expect(selection.clear).toHaveBeenCalledOnce();
    keyboard.destroy();
  });
});
