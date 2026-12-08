/** GT-R dimensions in metres (car-local, nose → -Z). */
export const CAR = {
  length: 4.71,
  half: 4.71 / 2,
  zFront: -1.4,
  zRear: 1.38,
  trackX: 0.8,
  wheelR: 0.35,
  tyreW: 0.27,
  archR: 0.4,
}

export const zToU = (z: number) => (z + CAR.half) / CAR.length
export const uToZ = (u: number) => -CAR.half + u * CAR.length

/** Removable panel regions in (u, v) loft space */
export const PANELS = {
  hood: { u0: zToU(-2.05), u1: zToU(-0.78), v0: 0.27, v1: 0.73 },
  /** left rear quarter panel (car's left = -X = low v) */
  quarter: { u0: zToU(0.42), u1: zToU(2.12), v0: 0.0, v1: 0.255 },
  /** opening in the lower body under the greenhouse (hidden inside it) */
  cabin: { u0: zToU(-0.62), u1: zToU(1.45), v0: 0.33, v1: 0.67 },
  /** greenhouse extent along z */
  greenhouse: { z0: -0.84, z1: 1.66 },
}
