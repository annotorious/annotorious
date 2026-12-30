import { createRoot, createSignal, flush } from 'solid-js';
import { expect, it } from 'vitest';
import { createToolRegistry, type DrawingMode, type DrawingTool } from '../../src/components';
import { createActiveTool } from '../../src/primitives/create-active-tool';

const setup = () => {
  const [enabled, setEnabled] = createSignal(true, { ownedWrite: true });
  const [mode, setMode] = createSignal<DrawingMode>('click', { ownedWrite: true });
  const [tool, setTool] = createSignal<DrawingTool>('rectangle', { ownedWrite: true });
  const [cancelVersion, setCancelVersion] = createSignal(0, { ownedWrite: true });

  const registry = createToolRegistry();

  const { activeTool, dispose } = createRoot(dispose => ({
    activeTool: createActiveTool({ enabled, mode, tool, cancelVersion }, registry),
    dispose
  }));
  flush();

  return { activeTool, dispose, registry, setCancelVersion, setEnabled, setMode, setTool };
}

it('changes identity on tool, mode and cancel changes only', () => {
  const { activeTool, dispose, registry, setCancelVersion, setEnabled, setMode, setTool } = setup();

  const initial = activeTool();
  expect(initial).toEqual({ tool: registry.get('rectangle'), mode: 'click', cancelVersion: 0 });

  // Registering another tool must not interrupt a drawing
  registry.register('other', { component: () => null });
  flush();
  expect(activeTool()).toBe(initial);

  setMode('drag');
  flush();
  const dragging = activeTool();
  expect(dragging).not.toBe(initial);
  expect(dragging?.mode).toBe('drag');

  setCancelVersion(1);
  flush();
  expect(activeTool()).not.toBe(dragging);

  setTool('polygon');
  flush();
  expect(activeTool()?.tool).toBe(registry.get('polygon'));

  setEnabled(false);
  flush();
  expect(activeTool()).toBeUndefined();

  dispose();
});

it('applies the mode enforced by the tool, and follows registry changes', () => {
  const { activeTool, dispose, registry, setTool } = setup();

  const unregister = registry.register('freehand', { component: () => null, opts: { drawingMode: 'drag' } });
  setTool('freehand');
  flush();
  expect(activeTool()).toMatchObject({ tool: registry.get('freehand'), mode: 'drag' });

  unregister();
  flush();
  expect(activeTool()).toBeUndefined();

  dispose();
});
