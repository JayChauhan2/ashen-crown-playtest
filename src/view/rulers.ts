import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Ruler } from '../sim/courts';

const regalia: Record<Ruler, [number, number, number, number]> = {
  veyra: [0x592e35, 0xc9a26a, 0xa83542, 7],
  redreach: [0x633326, 0xbd814d, 0x348476, 8],
  elderfen: [0x344b3a, 0xbcad7c, 0x455e32, 11],
  glasscourt: [0x295860, 0xc9ad8b, 0x3eaba8, 6],
  saltmere: [0x354753, 0xb3b1a0, 0x416681, 9],
  highmere: [0x514052, 0xd5aa66, 0x773951, 5],
};
export async function royalPortrait(id: Ruler, canvas: HTMLCanvasElement) {
  const gltf = await new GLTFLoader().loadAsync('/rulers/' + id + '.glb');
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.91;
  const scene = new T.Scene(),
    root = gltf.scene;
  scene.add(root);
  const pmrem = new T.PMREMGenerator(renderer),
    studio = new RoomEnvironment();
  const environment = pmrem.fromScene(studio, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.38;
  pmrem.dispose();
  studio.dispose();
  const [cloth, metal, gem, points] = regalia[id];
  const surface = (color: number, metalness = 0, roughness = 0.65) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
  const velvet = surface(cloth, 0, 0.91),
    gold = surface(metal, 0.78, 0.27),
    jewel = surface(gem, 0.35, 0.15),
    dark = surface(0x372c24, 0.42, 0.5);
  const mesh = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };
  const ellipsoid = (
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) => {
    const m = mesh(new T.SphereGeometry(1, 36, 20), mat, x, y, z);
    m.scale.set(a, b, c);
    return m;
  };
  // A draped shoulder mantle, with vertical pleats widening toward its hem.
  const verts: number[] = [],
    idx: number[] = [];
  const rings = [
    [-1.03, 0.51, 0.53],
    [-1.24, 0.65, 0.66],
    [-1.3, 0.88, 0.76],
    [-1.36, 1.22, 0.82],
    [-1.48, 1.37, 0.78],
    [-1.62, 1.71, 0.82],
    [-2.17, 1.87, 0.9],
  ];
  for (const [j, [y, rx, rz]] of rings.entries())
    for (let i = 0; i <= 96; i++) {
      const a = (i * Math.PI) / 48,
        wave = 1 + (0.035 * Math.cos(a * 18) * j) / 5;
      verts.push(Math.sin(a) * rx * wave, y - 0.08 * Math.cos(a), -0.36 + Math.cos(a) * rz * wave);
      if (j && i) {
        const n = j * 97 + i;
        idx.push(n - 98, n - 1, n, n - 98, n, n - 97);
      }
    }
  const cloak = new T.BufferGeometry();
  cloak.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  cloak.setIndex(idx);
  cloak.computeVertexNormals();
  mesh(cloak, velvet, 0, 0, 0);
  const band = (y: number, rx: number, rz: number, depth: number, mat: T.Material, z = -0.42) => {
    const m = mesh(new T.TorusGeometry(1, depth, 12, 96), mat, 0, y, z);
    m.rotation.x = Math.PI / 2;
    m.scale.set(rx, rz, 1);
    return m;
  };
  band(-1.1, 0.55, 0.57, 0.047, gold, -0.36);
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.16;
    ellipsoid(
      gold,
      Math.sin(a) * 1.05,
      -1.55 + 0.17 * Math.abs(Math.sin(a)),
      0.39 * Math.cos(a) + 0.06,
      0.075,
      0.058,
      0.034,
    );
  }
  const brooch = mesh(new T.OctahedronGeometry(0.14), jewel, 0, -1.63, 0.46);
  brooch.scale.set(0.8, 1.2, 0.47);
  // Individual circlets follow the forehead, with repoussé points and set stones.
  const y = 0.63,
    rx = 0.82,
    rz = 0.94,
    cz = -0.58;
  for (const dy of [-0.07, 0.05]) band(y + dy, rx, rz, 0.037, gold, cz);
  const strip = mesh(new T.CylinderGeometry(1, 1, 0.135, 96, 1, true), gold, 0, y, cz);
  strip.scale.set(rx, 1, rz);
  for (let i = 0; i < points; i++) {
    const a = (i * Math.PI * 2) / points,
      x = rx * Math.sin(a),
      z = cz + rz * Math.cos(a);
    const spike = mesh(new T.OctahedronGeometry(1), gold, x, y + 0.145, z);
    spike.scale.set(0.121, i === 0 ? 0.3 : 0.21, 0.055);
    spike.rotation.y = a;
    const inlay = ellipsoid(
      jewel,
      x + 0.036 * Math.sin(a),
      y + 0.058,
      z + 0.036 * Math.cos(a),
      0.057,
      0.078,
      0.028,
    );
    inlay.rotation.y = a;
  }
  for (const x of [-1, 1]) {
    const clasp = ellipsoid(dark, x * 0.91, -1.38, 0.07, 0.135, 0.135, 0.05);
    clasp.rotation.z = x * 0.3;
    ellipsoid(gold, x * 0.91, -1.38, 0.11, 0.088, 0.092, 0.034);
  }
  scene.add(new T.HemisphereLight(0xffebd7, 0x807977, 1.1));
  const light = (color: number, intensity: number, x: number, y: number, z: number) => {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xffe2c1, 2.5, -3, 4, 5);
  light(0xb4c9db, 0.85, 4, 0.5, 3);
  light(0xffce96, 2, 2, 3, -3);
  const camera = new T.PerspectiveCamera(29, canvas.width / canvas.height, 0.1, 30);
  camera.position.set(0, 0.2, 6.35);
  camera.lookAt(0, -0.29, -0.2);
  const draw = (angle = 0.16) => {
    root.rotation.y = angle;
    renderer.render(scene, camera);
  };
  draw();
  return {
    draw,
    dispose() {
      const assets = new Set<T.Material | T.Texture | T.BufferGeometry>();
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          assets.add(o.geometry);
          for (const mat of ([] as T.Material[]).concat(o.material)) {
            assets.add(mat);
            for (const v of Object.values(mat)) if (v instanceof T.Texture) assets.add(v);
          }
        }
      });
      for (const asset of assets) asset.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
