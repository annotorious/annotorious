import { describe, expect, it } from 'vitest';
import { resolveRenderStyle } from '../../../src/overlays/render/deck-overlay-utils';

describe('resolveRenderStyle', () => {
  it('uses the default style if no style is set', () => {
    const expected = {
      fillColor: [255, 255, 255, 64],
      lineColor: [255, 255, 255, 255],
      lineWidth: 1.5
    };
    expect(resolveRenderStyle()).toEqual(expected);
    expect(resolveRenderStyle({})).toEqual(expected);
  });

  it('applies the default opacity to colors without alpha', () => {
    const style = resolveRenderStyle({ fill: '#ff0000', stroke: 'rgb(0, 0, 255)' });
    expect(style.fillColor).toEqual([255, 0, 0, 64]);
    expect(style.lineColor).toEqual([0, 0, 255, 255]);
  });

  it('keeps the alpha channel of the color', () => {
    const style = resolveRenderStyle({ fill: 'rgba(255, 0, 0, 0.6)', stroke: '#0000ff80' });
    expect(style.fillColor).toEqual([255, 0, 0, 153]);
    expect(style.lineColor).toEqual([0, 0, 255, 128]);
  });

  it('gives explicit opacity precedence over alpha and defaults', () => {
    const style = resolveRenderStyle({
      fill: 'rgba(255, 0, 0, 0.6)',
      fillOpacity: 0,
      strokeOpacity: 0.4
    });
    expect(style.fillColor).toEqual([255, 0, 0, 0]);
    expect(style.lineColor).toEqual([255, 255, 255, 102]);
    expect(resolveRenderStyle({ fillOpacity: 2 }).fillColor).toEqual([255, 255, 255, 255]);
  });
});
