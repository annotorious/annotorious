import { parseSVGXML } from './svg-utils';
import { svgPathToMultiPolygonElement, svgPathToPolyline } from './path-parser';
import { 
  boundsFromPoints, 
  computeSVGPath, 
  multipolygonElementToPath, 
  pointsToSVGPath
} from '../../core';
import type { 
  Ellipse, 
  EllipseGeometry, 
  MultiPolygon,
  MultiPolygonGeometry, 
  Polygon, 
  PolygonGeometry, 
  Polyline,
  PolylineGeometry, 
  Rectangle,
  RectangleGeometry,
  Shape 
} from '../../core';

export interface SVGSelector {

  type: 'SvgSelector';

  value: string;

}

const numericAttribute = (element: Element, name: string): number => {
  const value = element.getAttribute(name);
  const number = value === null || value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(number))
    throw new Error(`Invalid SVG ${name} attribute`);
  return number;
}

const parseSVGPolygon = (value: string): Polygon => {
  const doc = parseSVGXML(value);
  const polygon = doc.nodeName === 'polygon' ? doc : doc.querySelector('polygon');
  const coordinates = polygon?.getAttribute('points')?.trim().split(/[\s,]+/).map(Number);
  if (!coordinates || coordinates.length < 6 || coordinates.length % 2 !== 0 || coordinates.some(n => !Number.isFinite(n)))
    throw new Error('Could not parse SVG polygon');

  const points: [number, number][] = [];
  for (let i = 0; i < coordinates.length; i += 2) {
    const x = coordinates[i];
    const y = coordinates[i + 1];
    if (x === undefined || y === undefined) throw new Error('Could not parse SVG polygon');
    points.push([x, y]);
  }

  return {
    type: 'POLYGON',
    geometry: {
      points,
      bounds: boundsFromPoints(points)
    }
  };
}

const parseSVGEllipse = (value: string): Ellipse => {
  const root = parseSVGXML(value);
  const doc = root.nodeName === 'ellipse' ? root : root.querySelector('ellipse');
  if (!doc) throw new Error('Could not parse SVG ellipse');

  const cx = numericAttribute(doc, 'cx');
  const cy = numericAttribute(doc, 'cy');
  const rx = numericAttribute(doc, 'rx');
  const ry = numericAttribute(doc, 'ry');

  const bounds = {
    minX: cx - rx,
    minY: cy - ry,
    maxX: cx + rx,
    maxY: cy + ry
  };

  return {
    type: 'ELLIPSE',
    geometry: {
      cx,
      cy,
      rx,
      ry,
      bounds
    }
  };
}

const parseSVGLine = (value: string): Polyline => {
  const root = parseSVGXML(value);
  const doc = root.nodeName === 'line' ? root : root.querySelector('line');
  if (!doc) throw new Error('Could not parse SVG line');

  const x1 = numericAttribute(doc, 'x1');
  const x2 = numericAttribute(doc, 'x2');
  const y1 = numericAttribute(doc, 'y1');
  const y2 = numericAttribute(doc, 'y2');

  const bounds = {
    minX: Math.min(x1, x2),
    minY: Math.min(y1, y2),
    maxX: Math.max(x1, x2),
    maxY: Math.max(y1, y2),
  };

  return {
    type: 'POLYLINE',
    editAs: 'line',
    geometry: {
      points: [
        { type: 'CORNER', point: [x1, y1] },
        { type: 'CORNER', point: [x2, y2] }
      ],
      bounds,
    },
  };
}

const parseSVGPathToPolyline = (value: string): Polyline => {
  const doc = parseSVGXML(value);

  const path = doc.nodeName === 'path' ? doc : Array.from(doc.querySelectorAll('path'))[0];
  const d = path?.getAttribute('d');

  if (!d)
    throw new Error('Could not parse SVG path');

  const polyline = svgPathToPolyline(d);

  if (polyline.points.length === 0)
    throw new Error('Could not parse SVG path');

  return {
    type: 'POLYLINE',
    geometry: polyline
  }
}

const parseSVGRect = (value: string): Rectangle => {
  const doc = parseSVGXML(value);

  const rect = doc.nodeName === 'rect' ? doc : Array.from(doc.querySelectorAll('rect'))[0];
  if (!rect) throw new Error('Could not parse SVG rect');

  const x = numericAttribute(rect, 'x');
  const y = numericAttribute(rect, 'y');
  const w = numericAttribute(rect, 'width');
  const h = numericAttribute(rect, 'height');

  const transform = rect.getAttribute('transform');
  let rot = 0;

  if (transform && transform.startsWith('rotate(')) {
    const match = transform.match(/rotate\(([^)]+)\)/);
    if (match?.[1]) {
      const angle = parseFloat(match[1]);
      rot = (angle * Math.PI) / 180;
    }
  }

  // Compute bounds
  const cx = x + w / 2;
  const cy = y + h / 2;

  const corners: [number, number][] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h]
  ];

  // Rotate corners around center
  const rotatedCorners: [number, number][] = corners.map(([px, py]) => {
    const dx = px - cx;
    const dy = py - cy;

    const cos = Math.cos(rot);
    const sin = Math.sin(rot);

    return [
      cx + dx * cos - dy * sin,
      cy + dx * sin + dy * cos
    ];
  });

  const bounds = boundsFromPoints(rotatedCorners);

  return {
    type: 'RECTANGLE',
    geometry: {
      x,
      y,
      w,
      h,
      rot,
      bounds
    }
  };
}

const parseSVGPathToPolygon = (value: string): Polygon | MultiPolygon => {
  const doc = parseSVGXML(value);

  const paths = doc.nodeName === 'path' ? [doc] : Array.from(doc.querySelectorAll('path'));
  const d = paths.map(path => path.getAttribute('d') || '');

  const polygons = d.map(d => {
    const element = svgPathToMultiPolygonElement(d);
    if (!element) throw new Error('Could not parse SVG path');
    return element;
  });
  if (polygons.length === 0) throw new Error('Could not parse SVG path');

  const outerPoints = polygons.reduce<[number, number][]>((points, element) => {
    const outerRing = element.rings[0];
    if (!outerRing) throw new Error('Could not parse SVG path');
    return [...points, ...outerRing.points]
  }, []);

  const bounds = boundsFromPoints(outerPoints);

  // No need to create a MultiPolygon if theres only a single element with an outer ring
  const isSinglePolygon = polygons.length === 1 && polygons[0]?.rings.length === 1;
  return isSinglePolygon ? {
    type: 'POLYGON',
    geometry: {
      points: outerPoints,
      bounds
    }
  } : {
    type: 'MULTIPOLYGON',
    geometry: {
      polygons,
      bounds
    }
  }
}

// SVG has no equivalent for `editAs`: store it as a data attribute, which other software ignores
const EDIT_AS_ATTRIBUTE = 'data-edit-as';

const serializeEditAs = ({ editAs }: Shape): string => {
  if (!editAs) return '';

  const escaped = editAs
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  return ` ${EDIT_AS_ATTRIBUTE}="${escaped}"`;
}

export const parseSVGSelector = (valueOrSelector: SVGSelector | string): Shape => {
  const value = typeof valueOrSelector === 'string' ? valueOrSelector : valueOrSelector.value;
  if (!value.includes(EDIT_AS_ATTRIBUTE)) return parseSVGShape(value);

  const editAs = parseSVGXML(value)
    .querySelector(`[${EDIT_AS_ATTRIBUTE}]`)?.getAttribute(EDIT_AS_ATTRIBUTE);

  // Remove the attribute, so that its value can't affect how the shape is parsed
  const shape = parseSVGShape(
    value.replace(new RegExp(`\\s${EDIT_AS_ATTRIBUTE}\\s*=\\s*("[^"]*"|'[^']*')`, 'g'), ''));

  return editAs ? { ...shape, editAs } : shape;
}

const parseSVGShape = (value: string): Shape => {
  if (value.includes('<polygon points='))
    return parseSVGPolygon(value);
  else if (value.includes('<path ') && (value.includes(' C ') || value.includes(' A ') || !value.includes('Z')))
    return parseSVGPathToPolyline(value);
  else if (value.includes('<path '))
    return parseSVGPathToPolygon(value);
  else if (value.includes('<ellipse ')) 
    return parseSVGEllipse(value);
  else if (value.includes("<line "))
    return parseSVGLine(value);
  else if (value.includes('<rect '))
    return parseSVGRect(value);
  else 
    throw new Error('Unsupported SVG shape: ' + value);
}

// Mirador-specific workaround: serialize an ellipse to two semicircular arcs,
// as reported here. https://github.com/ProjectMirador/mirador/issues/3875
const ellipseToPath = (cx: number, cy: number, rx: number, ry: number): string =>
  `M ${cx + rx},${cy} A ${rx},${ry} 0 1,1 ${cx - rx},${cy} A ${rx},${ry} 0 1,1 ${cx + rx},${cy} Z`;

const serializeMultiPolygon = (geom: MultiPolygonGeometry, attributes: string) => {
  const paths = geom.polygons.map(elem =>
    `<path fill-rule="evenodd" d="${multipolygonElementToPath(elem)}" />`);

  return `<g${attributes}>${paths.join('')}</g>`
} 

// Returns the start and end point if the shape is marked as a line, and (still) is one
const getLinePoints = ({ editAs, geometry }: Polyline): [[number, number], [number, number]] | undefined => {
  const [start, end, ...others] = geometry.points;
  if (editAs !== 'line' || geometry.closed || !start || !end || others.length > 0) return;

  return start.type === 'CORNER' && end.type === 'CORNER' ? [start.point, end.point] : undefined;
}

export const serializeSVGSelector = (shape: Shape, miradorSafeSerialization: boolean = false): SVGSelector => {
  let value: string | undefined;

  // Mirador: keep to the bare minimum
  const editAs = miradorSafeSerialization ? '' : serializeEditAs(shape);

  switch (shape.type) {
    case 'RECTANGLE': {
      const geom = shape.geometry as RectangleGeometry;
      const { x, y, w, h, rot } = geom;

      if (!rot) {
        value = `<svg><rect x="${x}" y="${y}" width="${w}" height="${h}"${editAs} /></svg>`;
      } else {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const angle = ((rot ?? 0) * 180) / Math.PI;

        value = `<svg><rect x="${x}" y="${y}" width="${w}" height="${h}" transform="rotate(${angle} ${cx} ${cy})"${editAs} /></svg>`;
      }
      break;
    }
    case 'POLYGON': {
      const geom = shape.geometry as PolygonGeometry;
      const { points } = geom;

      // Mirador only supports <path>, not <polygon>
      value = miradorSafeSerialization
        ? `<svg><path d="${pointsToSVGPath(points)}" /></svg>`
        : `<svg><polygon points="${points.map((xy) => xy.join(',')).join(' ')}"${editAs} /></svg>`;
      break;
    }
    case 'ELLIPSE': {
      const geom = shape.geometry as EllipseGeometry;
      const { cx, cy, rx, ry } = geom;

      // Mirador doesn't render <ellipse> outlines
      value = miradorSafeSerialization
        ? `<svg><path d="${ellipseToPath(cx, cy, rx, ry)}" /></svg>`
        : `<svg><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${editAs} /></svg>`;
      break;
    }
    case 'MULTIPOLYGON': {
      const geom = shape.geometry as MultiPolygonGeometry;
      value = `<svg>${serializeMultiPolygon(geom, editAs)}</svg>`;
      break;
    }
    case 'POLYLINE': {
      // Mirador only supports <path>, not <line>
      const line = miradorSafeSerialization ? undefined : getLinePoints(shape);

      if (line) {
        const [[x1, y1], [x2, y2]] = line;
        value = `<svg><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" /></svg>`;
      } else {
        const d = computeSVGPath(shape.geometry as PolylineGeometry);
        value = `<svg><path d="${d}"${editAs} /></svg>`;
      }
    }
  }

  if (value) {
    return { type: 'SvgSelector', value };
  } else {
    throw new Error(`Unsupported shape type: ${shape.type}`);
  }
}