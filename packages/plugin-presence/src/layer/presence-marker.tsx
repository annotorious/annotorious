import { createEffect, createMemo, createSignal, For, Show, untrack } from 'solid-js';
import type { AnyImageAnnotator, ImageTransform } from '@annotorious/core-image';
import { createElementSize } from './create-element-size';
import type { PresenceTarget } from './create-presence-targets';
import { getOutlinePath, getOutlines, getRotationHandle, type Outline } from './outline';
import { placeFlag, type Size } from './place-flag';

/** More names than this are summarized as a number **/
const MAX_NAMES = 2;

/** Radius of the ring around points, in screen pixels **/
const POINT_RADIUS = 8;

/** Keeps the flag clear of the editor handles, if the user is editing the same annotation **/
const EDITOR_LIFT = 8;

interface PresenceMarkerProps {

  anno: AnyImageAnnotator;

  target: PresenceTarget;

  /** Size of the annotation layer **/
  view: Size;

}

const toScreen = ({ points, closed }: Outline, [a, b, c, d, e, f]: ImageTransform): Outline => ({
  points: points.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]),
  closed
});

const isInView = ({ points }: Outline, { width, height }: Size) =>
  points.some(([x]) => x >= 0) && points.some(([x]) => x <= width) &&
  points.some(([, y]) => y >= 0) && points.some(([, y]) => y <= height);

/** Outline and name flag for an annotation that other users are working on **/
export const PresenceMarker = (props: PresenceMarkerProps) => {
  const [transform, setTransform] = createSignal<ImageTransform | undefined>(undefined, { ownedWrite: true });

  const source = createMemo(() => props.target.source);

  // No effect argument: tells Solid that this reads from outside (the viewer), not from `source`
  createEffect(source, () =>
    untrack(() => props.anno.observeImageTransform(source(), next => setTransform(next))));

  const [flag, setFlag] = createSignal<HTMLElement>();

  const flagSize = createElementSize(flag);

  // Don't compute again unless the shape has really changed
  const shape = createMemo(() => props.target.shape);

  const isPoint = () => shape().type === 'POINT';

  const outlines = createMemo(() => getOutlines(shape()));

  const path = createMemo(() => getOutlinePath(shape()));

  const color = () => props.target.peers[0].appearance.color;

  const names = () => props.target.peers.slice(0, MAX_NAMES);

  const more = () => props.target.peers.length - MAX_NAMES;

  let previous: { idx: number, vertex: number } | undefined;

  const placement = createMemo(() => {
    const matrix = transform();
    if (!matrix) return undefined;

    // Use the largest part that's in view
    for (const [idx, outline] of outlines().entries()) {
      const onScreen = toScreen(outline, matrix);
      if (!isInView(onScreen, props.view)) continue;

      const [x, y] = onScreen.points[0]!;

      const next = placeFlag(
        isPoint() ? { points: [[x, y - POINT_RADIUS]], closed: false } : onScreen,
        flagSize(),
        props.view,
        {
          lift: props.target.isSelected ? EDITOR_LIFT : 0,
          avoid: props.target.isSelected && shape().type === 'RECTANGLE' ? getRotationHandle(onScreen) : undefined,
          vertex: previous?.idx === idx ? previous.vertex : undefined
        });

      previous = { idx, vertex: next.vertex };
      return { ...next, origin: [x, y] as const };
    }

    return undefined;
  });

  return (
    <div
      class={['a9s-presence-marker', { draft: props.target.isDraft }]}
      data-id={props.target.id}
      style={{ '--a9s-presence-color': color() }}>
      <svg>
        {/* If the user has selected the same annotation, its editor already highlights the shape */}
        <Show when={!props.target.isSelected && transform()}>
          {matrix => (
            <Show
              when={isPoint()}
              fallback={
                <g transform={`matrix(${matrix().join(' ')})`}>
                  <path class="a9s-presence-outline-bg" d={path()} />
                  <path class="a9s-presence-outline" d={path()} />
                </g>
              }>
              <Show when={placement()}>
                {current => (
                  <>
                    <circle class="a9s-presence-outline-bg" cx={current().origin[0]} cy={current().origin[1]} r={POINT_RADIUS} />
                    <circle class="a9s-presence-outline" cx={current().origin[0]} cy={current().origin[1]} r={POINT_RADIUS} />
                  </>
                )}
              </Show>
            </Show>
          )}
        </Show>

        <Show when={placement()?.stem}>
          {stem => <line class="a9s-presence-stem" x1={stem().x} x2={stem().x} y1={stem().y1} y2={stem().y2} />}
        </Show>
      </svg>

      <div
        ref={setFlag}
        class={['a9s-presence-flag', { attached: Boolean(placement()?.attached) }]}
        style={{
          transform: `translate(${placement()?.x ?? 0}px, ${placement()?.y ?? 0}px)`,
          visibility: placement() ? 'visible' : 'hidden'
        }}>
        <For each={names()} keyed={peer => peer.user.id}>
          {peer => (
            <span
              class="a9s-presence-name"
              dir="auto"
              style={{
                'background-color': peer().appearance.color,
                color: peer().appearance.textColor
              }}>{peer().appearance.label}</span>
          )}
        </For>

        <Show when={more() > 0}>
          <span class="a9s-presence-more">+{more()}</span>
        </Show>
      </div>
    </div>
  )

}
