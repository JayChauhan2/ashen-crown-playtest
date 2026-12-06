import * as T from 'three';
import type { Kind } from '../sim/types';

const bronze = 0xb67838,
  iron = 0x434e5a,
  ivory = 0xe7d9b1,
  clay = 0x944222,
  jade = 0x37857a;
const cube = new T.BoxGeometry(),
  orb = new T.IcosahedronGeometry(1, 1),
  jewel = new T.OctahedronGeometry(1),
  barrel = new T.CylinderGeometry(0.8, 1, 1, 10);
const materials = new Map<number, T.MeshStandardMaterial>();
function part(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  tone: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!materials.has(tone))
    materials.set(
      tone,
      new T.MeshStandardMaterial({
        color: tone,
        roughness: 0.68,
        metalness: tone === bronze || tone === iron ? 0.38 : 0.06,
        flatShading: true,
      }),
    );
  const m = new T.Mesh(geo, materials.get(tone));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
function joint(parent: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function company(kind: Kind, color: number) {
  const root = new T.Group(),
    torso = joint(root, 0, 0, 0),
    limbs: T.Group[] = [],
    arms: T.Group[] = [];
  if (kind === 'moth') {
    part(torso, orb, iron, 0, 0.05, 0, 0.33, 0.28, 0.85);
    part(torso, orb, bronze, 0, 0.12, 0.62, 0.3, 0.28, 0.33);
    part(torso, jewel, 0xffcf5a, 0, 0.01, -0.64, 0.3, 0.31, 0.47);
    for (const side of [-1, 1]) {
      const wing = joint(torso, side * 0.18, 0.15, 0);
      arms.push(wing);
      part(wing, jewel, color, side * 0.77, 0, 0.17, 0.92, 0.09, 0.63).rotation.y = side * 0.35;
      part(wing, jewel, ivory, side * 0.55, 0, -0.48, 0.6, 0.065, 0.47);
      part(wing, orb, bronze, side * 0.93, 0.06, 0.23, 0.19, 0.05, 0.18);
      part(torso, cube, ivory, side * 0.18, 0.38, 0.86, 0.05, 0.05, 0.46).rotation.y = side * 0.4;
    }
  } else if (kind === 'kiln') {
    part(torso, cube, bronze, 0, 0.6, 0, 1.18, 0.2, 1.55);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const wheel = joint(torso, side * 0.65, 0.4, end * 0.53);
        limbs.push(wheel);
        part(wheel, barrel, iron, 0, 0, 0, 0.38, 0.19, 0.38).rotation.z = Math.PI / 2;
        part(wheel, cube, bronze, side * 0.1, 0, 0, 0.08, 0.59, 0.1);
      }
    const tube = joint(torso, 0, 0.88, 0);
    arms.push(tube);
    part(tube, barrel, clay, 0, 0.25, 0.18, 0.54, 1.08, 0.54).rotation.x = 0.7;
    part(tube, barrel, bronze, 0, 0.59, 0.47, 0.54, 0.22, 0.54).rotation.x = 0.7;
    part(tube, orb, 0xff8e30, 0, 0.73, 0.59, 0.34, 0.16, 0.34);
    part(torso, cube, color, 0, 0.85, -0.55, 0.74, 0.41, 0.38);
  } else {
    const hero = kind === 'commander';
    part(torso, hero ? barrel : orb, hero ? iron : jade, 0, 1.26, 0, 0.59, 0.68, 0.39);
    part(torso, cube, bronze, 0, 1, 0, 0.9, 0.17, 0.59);
    part(torso, jewel, color, 0, 1.44, 0.36, 0.27, 0.36, 0.1);
    part(torso, hero ? orb : cube, ivory, 0, 1.96, 0.03, 0.4, 0.39, 0.37);
    part(torso, cube, iron, 0, 2.02, 0.25, 0.46, 0.16, 0.18);
    part(torso, cube, 0xffc763, 0, 2.02, 0.35, 0.33, 0.055, 0.06);
    for (const side of [-1, 1]) {
      const leg = joint(torso, side * 0.28, 0.91, 0);
      limbs.push(leg);
      part(leg, cube, iron, 0, -0.29, 0, 0.32, 0.58, 0.35);
      part(leg, orb, ivory, 0, -0.66, 0.09, 0.26, 0.19, 0.33);
      const arm = joint(torso, side * 0.59, 1.67, 0);
      arms.push(arm);
      part(arm, orb, hero ? bronze : ivory, 0, 0, 0, 0.34, 0.32, 0.38);
      part(arm, cube, iron, 0, -0.34, 0, 0.28, 0.47, 0.25);
      part(arm, jewel, hero ? color : jade, 0, -0.62, 0.09, 0.36, 0.38, 0.37);
    }
    if (hero) {
      part(torso, jewel, color, 0, 2.39, -0.03, 0.13, 0.31, 0.18);
      part(torso, barrel, color, 0, 1.05, -0.25, 0.61, 0.94, 0.24);
    }
  }
  return { root, torso, arms, limbs };
}
