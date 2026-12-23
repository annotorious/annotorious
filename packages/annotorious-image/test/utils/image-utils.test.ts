import { afterEach, describe, expect, it } from 'vitest';
import { getImageSize, resolveImage, wrapImage } from '../../src/utils';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('resolveImage', () => {
  it('resolves element IDs and elements', () => {
    const img = document.createElement('img');
    img.id = 'image';
    document.body.appendChild(img);

    expect(resolveImage('image')).toBe(img);
    expect(resolveImage(img)).toBe(img);
  });

  it('rejects missing, unsupported, and detached elements', () => {
    document.body.innerHTML = '<div id="div"></div>';

    expect(() => resolveImage('missing')).toThrow(`No element with ID 'missing'`);
    expect(() => resolveImage('div')).toThrow('IMG or CANVAS');
    expect(() => resolveImage(document.createElement('img'))).toThrow('attached');
  });
});

describe('getImageSize', () => {
  it('uses natural size for loaded images, and falls back to width and height', () => {
    const img = document.createElement('img');
    img.width = 320;
    img.height = 200;
    expect(getImageSize(img)).toEqual({ width: 320, height: 200 });

    Object.defineProperty(img, 'naturalWidth', { value: 640 });
    Object.defineProperty(img, 'naturalHeight', { value: 400 });
    expect(getImageSize(img)).toEqual({ width: 640, height: 400 });
  });

  it('uses the pixel size of canvases', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 50;
    expect(getImageSize(canvas)).toEqual({ width: 100, height: 50 });
  });
});

describe('wrapImage', () => {
  it('wraps the image in place, and restores the original DOM on unwrap', () => {
    document.body.innerHTML = '<p>before</p><img id="image" style="display: inline; border: 1px solid red"><p>after</p>';
    const img = document.getElementById('image') as HTMLImageElement;

    const { container, unwrap } = wrapImage(img);

    expect(container.parentElement).toBe(document.body);
    expect(container.previousElementSibling?.textContent).toBe('before');
    expect(img.parentElement).toBe(container);
    expect(img.style.display).toBe('block');
    expect(container.style.position).toBe('relative');

    unwrap();

    expect(img.parentElement).toBe(document.body);
    expect(img.previousElementSibling?.textContent).toBe('before');
    expect(img.nextElementSibling?.textContent).toBe('after');
    expect(img.style.display).toBe('inline');
    expect(img.style.borderStyle).toBe('solid');
    expect(container.isConnected).toBe(false);
  });
});
