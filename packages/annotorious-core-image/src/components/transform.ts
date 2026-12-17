export interface Transform { 

  toImageCoordinates(evt: PointerEvent): [ number, number ];

}

export const IdentityTransform: Transform = {

  toImageCoordinates: (evt: PointerEvent) => [evt.offsetX, evt.offsetY]

}