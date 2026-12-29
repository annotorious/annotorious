import { expect, it, vi } from 'vitest';
import { SyncedDeck } from '../../../src/overlays/render/synced-deck';

vi.mock('@deck.gl/core', () => ({ Deck: class {} }));

it('applies pending layer updates before painting', () => {
  const calls: string[] = [];

  const deck = Object.assign(new SyncedDeck({}), {
    layerManager: { updateLayers: () => calls.push('updateLayers') },
    redraw: () => calls.push('redraw')
  });

  deck.redrawSynced();
  expect(calls).toEqual(['updateLayers', 'redraw']);
});

it('does not fail before Deck is initialized', () => {
  const redraw = vi.fn();
  const deck = Object.assign(new SyncedDeck({}), { layerManager: null, redraw });

  deck.redrawSynced();
  expect(redraw).toHaveBeenCalledOnce();
});
