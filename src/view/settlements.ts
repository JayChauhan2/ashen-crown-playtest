import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Paint the facade and individual courses of tile at model scale so distant villages
// retain a roofline and close views resolve shutters, rafters and limewash.
function painted(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  draw(c);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return new T.MeshStandardMaterial({ map: tex, roughness: 0.94 });
}
let seed = 97281;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const paintPlaster = () =>
  painted((c) => {
    c.fillStyle = '#dfc99c';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = random() < 0.5 ? '#846d4726' : '#ffedc739';
      c.fillRect(random() * 256, random() * 256, 1 + random() * 5, random() * 3);
    }
    const beam = (x: number, y: number, u: number, v: number, w: number) => {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.lineWidth = w;
      c.strokeStyle = '#503628';
      c.stroke();
      c.beginPath();
      c.moveTo(x + 1, y + 1);
      c.lineTo(u + 1, v + 1);
      c.lineWidth = 1;
      c.strokeStyle = '#977551';
      c.stroke();
    };
    for (const x of [4, 84, 173, 252]) beam(x, 0, x, 256, 9);
    for (const y of [6, 98, 234]) beam(0, y, 256, y, 9);
    for (const x of [10, 176]) {
      beam(x, 91, x + 65, 12, 7);
      beam(x, 228, x + 63, 117, 8);
    }
    for (const x of [26, 112, 196]) {
      c.fillStyle = '#715337';
      c.fillRect(x - 3, 27, 34, 46);
      c.fillStyle = '#283634';
      c.fillRect(x, 30, 28, 38);
      c.fillStyle = '#b0a484';
      c.fillRect(x + 13, 30, 2, 38);
      c.fillRect(x, 47, 28, 2);
      c.fillStyle = '#584836';
      c.fillRect(x - 5, 69, 38, 5);
      c.fillStyle = '#667567';
      c.fillRect(x - 9, 32, 7, 35);
      c.fillRect(x + 30, 32, 7, 35);
    }
    c.fillStyle = '#433126';
    c.fillRect(110, 128, 37, 107);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? '#71513a' : '#785941';
      c.fillRect(112 + i * 6, 131, 5, 100);
    }
    c.fillStyle = '#c1ac6e';
    c.fillRect(137, 180, 3, 5);
    c.fillStyle = '#938879';
    c.fillRect(0, 239, 256, 17);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = '#635e50';
      c.fillRect(i * 36, 240, 2, 16);
    }
  });
export function surfaceMap(name: string) {
  const tex = new T.TextureLoader().load('/materials/' + name + '.webp');
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
let roofs: T.MeshStandardMaterial[];
let plaster: T.MeshStandardMaterial;
export function tiledRoof(style: number) {
  if (!roofs) {
    const clay = surfaceMap('clay_roof_tiles'),
      slate = surfaceMap('grey_roof_tiles');
    roofs = [
      new T.MeshStandardMaterial({ map: clay, color: 0xffdbba, roughness: 0.94 }),
      new T.MeshStandardMaterial({ map: slate, color: 0xb1cbd1, roughness: 0.88 }),
      new T.MeshStandardMaterial({ map: clay, color: 0xe3c0aa, roughness: 0.96 }),
    ];
  }
  return roofs[style];
}
const dark = new T.MeshStandardMaterial({ color: 0x564331 });
const lightStone = new T.MeshStandardMaterial({ color: 0xa69479 });
const lime = new T.MeshStandardMaterial({ color: 0xd7c395, side: T.DoubleSide });
const gableFace = new T.BufferGeometry();
gableFace.setAttribute(
  'position',
  new T.Float32BufferAttribute([0, 0, -1.02, 0, 0.91, 0, 0, 0, 1.02], 3),
);
gableFace.computeVertexNormals();
const cube = new T.BoxGeometry(1, 1, 1);
function add(
  parent: T.Group,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = new T.Mesh(cube, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
export function cottage(
  parent: T.Group,
  x: number,
  z: number,
  angle: number,
  size: number,
  style: number,
) {
  plaster ??= paintPlaster();

  const house = new T.Group();
  house.position.set(x, 0, z);
  house.rotation.y = angle;
  house.scale.setScalar(size);
  parent.add(house);
  add(house, lightStone, 0, 0.18, 0, 2.85, 0.36, 2.12);
  add(house, plaster, 0, 1.06, 0, 2.76, 1.72, 2.02);
  const pitch = 0.68,
    rise = 1.26 * Math.tan(pitch);
  for (const side of [-1, 1]) {
    const slope = add(
      house,
      tiledRoof(style % 3),
      0,
      1.84 + rise / 2,
      side * 0.63,
      3.22,
      0.14,
      1.26 / Math.cos(pitch),
    );
    slope.rotation.x = side * pitch;
    add(house, dark, 0, 1.72, side * 1.12, 3.08, 0.14, 0.13);
  }
  add(house, dark, 0, 1.87 + rise, 0, 3.27, 0.15, 0.14);
  for (const x of [-1.39, 1.39]) {
    const gable = new T.Mesh(gableFace, lime);
    gable.position.set(x, 1.87, 0);
    house.add(gable);
    add(house, dark, x + 0.015 * Math.sign(x), 2.27, 0, 0.09, 0.84, 0.08);
  }
  if (style % 3 === 0) {
    const porch = add(house, tiledRoof(0), 0, 1.1, 1.4, 1.65, 0.1, 0.94);
    porch.rotation.x = 0.23;
    for (const post of [-0.73, 0.73]) add(house, dark, post, 0.5, 1.8, 0.1, 1, 0.1);
  }
  add(house, lightStone, 0.87, 2.59, -0.37, 0.34, 1.39, 0.4);
  add(house, dark, 0.87, 3.26, -0.37, 0.45, 0.16, 0.51);
  add(house, dark, 0, 0.16, 1.19, 1.1, 0.17, 0.46);
}
// Batch the permanent architecture by material. Flags and ownership effects stay independent.
export function bakeBuildings(group: T.Group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(),
    byMaterial = new Map<T.Material, T.BufferGeometry[]>();
  group.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const batch = byMaterial.get(o.material) ?? [];
    batch.push(geo);
    byMaterial.set(o.material, batch);
  });
  group.clear();
  for (const [mat, parts] of byMaterial) {
    const merged = mergeGeometries(parts)!;
    const mesh = new T.Mesh(merged, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    parts.forEach((g) => g.dispose());
  }
}
