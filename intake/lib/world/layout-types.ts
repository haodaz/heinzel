// Shared shapes on the workshop floor (world units: x to the right along the back wall, z toward the camera).

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Point {
  x: number;
  z: number;
}
