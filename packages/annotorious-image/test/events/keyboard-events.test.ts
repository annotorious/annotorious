import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachKeyboardCommands } from '../../src/events/keyboard-events';

const keydown = (
  target: EventTarget,
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean } = {}
) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
  target.dispatchEvent(event);
  return event;
}

const setup = (userAgent: string, undoRedoKeys = true) => {
  vi.stubGlobal('navigator', { userAgent });

  const container = document.createElement('div');
  document.body.appendChild(container);

  const undoStack = { undo: vi.fn(), redo: vi.fn() };
  const onEscape = vi.fn();
  const keyboard = attachKeyboardCommands(container, undoStack, { undoRedoKeys, onEscape });

  return { container, undoStack, onEscape, keyboard };
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('keyboard commands', () => {
  it('uses Ctrl+Z / Ctrl+Y outside macOS', () => {
    const { container, undoStack } = setup('Windows');

    expect(keydown(container, 'z', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(undoStack.undo).toHaveBeenCalledOnce();

    keydown(container, 'y', { ctrlKey: true });
    expect(undoStack.redo).toHaveBeenCalledOnce();

    keydown(container, 'z', { metaKey: true });
    keydown(container, 'z', { ctrlKey: true, altKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();
  });

  it('uses Cmd+Z / Cmd+Shift+Z on macOS', () => {
    const { container, undoStack } = setup('Mac OS X');

    keydown(container, 'z', { metaKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();

    keydown(container, 'Z', { metaKey: true, shiftKey: true });
    expect(undoStack.redo).toHaveBeenCalledOnce();

    keydown(container, 'z', { ctrlKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();
  });

  it('handles keys from elements inside the container', () => {
    const { container, undoStack } = setup('Windows');
    const child = document.createElement('span');
    container.appendChild(child);

    keydown(child, 'z', { ctrlKey: true });
    expect(undoStack.undo).toHaveBeenCalledOnce();
  });

  it('ignores keys in editable fields', () => {
    const { container, undoStack, onEscape } = setup('Windows');
    const input = document.createElement('input');
    container.appendChild(input);

    keydown(input, 'z', { ctrlKey: true });
    keydown(input, 'Escape');

    expect(undoStack.undo).not.toHaveBeenCalled();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('can disable undo/redo shortcuts, but keeps Escape', () => {
    const { container, undoStack, onEscape } = setup('Windows', false);

    keydown(container, 'z', { ctrlKey: true });
    keydown(container, 'Escape');

    expect(undoStack.undo).not.toHaveBeenCalled();
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it('detaches on destroy', () => {
    const { container, undoStack, keyboard } = setup('Windows');
    keyboard.destroy();
    keydown(container, 'z', { ctrlKey: true });
    expect(undoStack.undo).not.toHaveBeenCalled();
  });
});
