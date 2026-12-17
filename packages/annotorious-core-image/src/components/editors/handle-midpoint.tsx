interface MidpointHandleProps {

  x: number;

  y: number;

  scale: number;

  onPointerDown(evt: PointerEvent): void;

}

export const MidpointHandle = (props: MidpointHandleProps) => {
  const radius = () => 4 / props.scale;

  return (
    <g class="a9s-polygon-midpoint">
      <circle
        class="a9s-polygon-midpoint-buffer"
        cx={props.x} cy={props.y} r={1.75 * radius()}
        onPointerDown={props.onPointerDown} />

      <circle 
        class="a9s-polygon-midpoint-outer" 
        cx={props.x} 
        cy={props.y}
        r={radius()} />

      <circle 
        class="a9s-polygon-midpoint-inner" 
        cx={props.x} 
        cy={props.y} 
        r={radius()} />
    </g>
  );
}
