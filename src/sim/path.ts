import { clamp } from './data';
import type { Pos } from './types';
export function route(_from: Pos, to: Pos): Pos[] {
  return [{ x: clamp(to.x, -47, 47), z: clamp(to.z, -32, 32) }];
}
