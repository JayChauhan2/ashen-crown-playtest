import {
  growWoodland,
  paintValley,
  plantFields,
  watercourse,
  meadow,
  riverbank,
} from './countryside';
import { cottage, bakeBuildings, tiledRoof, surfaceMap } from './settlements';
import { capitals, borders } from '../sim/kingdoms';
import * as T from 'three';
import { elevation } from '../sim/data';
import type { Site } from '../sim/types';
export const COLORS = { player: 0x70d9e2, enemy: 0xe9654e, neutral: 0xbeb89e, gold: 0xe8c57b };
export const material = (color: number, roughness = 0.8, metalness = 0.1) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
export const stone = material(0xb5a798),
  trim = material(0x8b8c80),
  roof = material(0xc0ccd0, 0.85, 0.07),
  gold = material(0xb89248, 0.35, 0.7);
const box = new T.BoxGeometry(1, 1, 1),
  cylinder = new T.CylinderGeometry(1, 1, 1, 8),
  cone = new T.ConeGeometry(1, 1, 8);
export function piece(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
) {
  const m = new T.Mesh(geometry, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function makeSite(site: Site) {
  const g = new T.Group();
  g.position.set(site.x, elevation(site.x, site.z), site.z);
  roof.map = tiledRoof(1).map;
  const team = material(COLORS[site.owner], 0.5, 0.25);
  const glow = new T.MeshStandardMaterial({
    color: COLORS[site.owner],
    emissive: COLORS[site.owner],
    emissiveIntensity: 2.5,
    roughness: 0.3,
    metalness: 0.6,
  });
  const ring = new T.Mesh(
    new T.RingGeometry(site.kind === 'keep' ? 5 : 3.2, site.kind === 'keep' ? 5.15 : 3.35, 64),
    new T.MeshBasicMaterial({
      color: COLORS[site.owner],
      transparent: true,
      opacity: 0.21,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  g.add(ring);
  const cloth = new T.PlaneGeometry(0.8, 1.6, 5, 5);
  const bannerMaterial = team.clone();
  bannerMaterial.side = T.DoubleSide;
  const banner = piece(g, cloth, bannerMaterial, 0, site.kind === 'keep' ? 7 : 4.8, 0.3, 1, 1, 1);
  const flag = piece(g, box, gold, -0.48, banner.position.y, 0.3, 0.08, 3, 0.08);
  flag.castShadow = false;
  if (site.id.startsWith('camp-')) {
    for (const x of [-1.25, 1.25]) {
      piece(g, cone, team, x, 0.85, 0, 1.4, 1.7, 1.4).rotation.y = Math.PI / 4;
      piece(g, box, gold, x, 1.25, 0, 0.08, 2.5, 0.08);
    }
  } else if (site.kind === 'keep') {
    piece(g, box, stone, 0, 1.5, 0, 7, 3, 6);
    piece(g, box, trim, 0, 0.2, 0, 8, 0.5, 7);
    piece(g, box, stone, 0, 4, -0.7, 3.8, 6, 3.4);
    piece(g, cone, roof, 0, 8, -0.7, 3.4, 3, 3.4).rotation.y = Math.PI / 4;
    for (const x of [-3.4, 3.4])
      for (const z of [-2.8, 2.8]) {
        piece(g, cylinder, stone, x, 2.5, z, 1.3, 5, 1.3);
        piece(g, cylinder, trim, x, 4.7, z, 1.5, 0.45, 1.5);
        piece(g, cone, roof, x, 6.1, z, 1.6, 2.5, 1.6);
        piece(g, box, team, x, 3.9, z + 1.24, 0.7, 1.3, 0.08);
      }
    for (let i = -3; i <= 3; i++)
      for (const z of [-3, 3]) piece(g, box, trim, i, 3.3, z, 0.5, 0.65, 0.6);
    const gate = piece(g, box, material(0x151b1b), 0, 1.2, 3.05, 1.8, 2.4, 0.15);
    gate.castShadow = false;
    for (const x of [-1.3, 1.3]) piece(g, box, glow, x, 2.1, 3.2, 0.18, 0.6, 0.18);
    piece(g, box, glow, 0, 5.5, 1.04, 0.7, 1.5, 0.08);
    for (const x of [-1.25, 0, 1.25])
      for (const y of [4.2, 5.7]) {
        piece(g, box, material(0x111e22), x, y, 1.04, 0.45, 0.9, 0.12);
        piece(g, box, glow, x, y, 1.12, 0.18, 0.6, 0.04);
        piece(g, cone, trim, x, y + 0.58, 1.05, 0.35, 0.45, 0.22);
      }
    for (const x of [-2.4, 2.4]) {
      piece(g, box, trim, x, 2.3, 2.8, 0.4, 4.8, 0.7);
      piece(g, cone, gold, x, 4.9, 2.8, 0.28, 0.9, 0.28);
    }
    for (const z of [-1.7, 0, 1.7])
      for (const x of [-3.56, 3.56]) piece(g, box, team, x, 2.3, z, 0.07, 1.4, 0.6);
    const ward = new T.Group();
    cottage(ward, -5.15, -0.95, 0.27, 1.05, 0);
    cottage(ward, -4.9, 2.45, 0.07, 0.81, 1);
    cottage(ward, 4.7, 1.5, -0.45, 0.9, 0);
    g.add(ward);
  } else if (site.kind === 'seat') {
    const capital = capitals.find((c) => c.id === site.id)!;
    const village = new T.Group();
    cottage(village, 0, 0, 0.18, 1.38, capitals.indexOf(capital) % 3);
    const towerX = -0.9,
      towerZ = -0.72;
    piece(g, box, stone, towerX, 2.45, towerZ, 1.45, 4.9, 1.45);
    piece(g, box, trim, towerX, 4.54, towerZ, 1.68, 0.17, 1.68);
    piece(g, box, material(0x383932), towerX, 4.38, towerZ + 0.74, 0.55, 0.62, 0.09);
    piece(
      g,
      cone,
      tiledRoof(capitals.indexOf(capital) % 3),
      towerX,
      5.46,
      towerZ,
      1.44,
      1.65,
      1.44,
    );
    banner.position.y = 6.2;
    flag.position.y = 6.2;
    banner.position.x = towerX;
    flag.position.x = towerX - 0.48;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + 0.24;
      cottage(
        village,
        3.55 * Math.cos(a),
        3.55 * Math.sin(a),
        Math.PI * 1.5 - a,
        0.76 + (i % 2) * 0.14,
        (capitals.indexOf(capital) + (i % 2)) % 3,
      );
    }
    g.add(village);
  } else if (site.kind === 'mill') {
    const lodge = new T.Group();
    cottage(lodge, 0, 0, 0, 1.05, 2);
    g.add(lodge);
    for (let i = 0; i < 4; i++)
      piece(
        g,
        cylinder,
        material(0x8c5633),
        -1.6,
        0.42 + i * 0.16,
        (i % 2) * 0.62,
        0.32,
        2.6,
        0.32,
      ).rotation.z = Math.PI / 2;
    const wheel = piece(g, cylinder, gold, 1.34, 0.95, 0, 1.05, 0.35, 1.05);
    wheel.rotation.z = Math.PI / 2;
  } else if (site.kind === 'quarry') {
    for (let i = 0; i < 8; i++)
      piece(
        g,
        box,
        trim,
        ((i % 3) - 1) * 1.2,
        0.35 + Math.floor(i / 3) * 0.45,
        (i % 2) * 0.7,
        1.15,
        0.7,
        0.95,
      );
    piece(g, box, gold, -1, 1.8, -0.6, 0.22, 3.6, 0.22);
    piece(g, box, roof, -0.1, 3.4, -0.6, 2.2, 0.23, 0.25);
    piece(g, cylinder, trim, 0.83, 2.48, -0.6, 0.04, 1.9, 0.04);
  } else if (site.kind === 'forge') {
    piece(g, box, stone, 0, 1.2, 0, 3.6, 2.4, 3);
    piece(g, cone, roof, 0, 3, 0, 3, 1.8, 2.7).rotation.y = Math.PI / 4;
    piece(g, box, stone, 1, 3.2, -0.6, 0.8, 4, 0.8);
    piece(
      g,
      box,
      new T.MeshStandardMaterial({ color: 0xffac52, emissive: 0xff6a1b, emissiveIntensity: 1.35 }),
      0,
      0.9,
      1.51,
      1.4,
      1.2,
      0.08,
    );
    piece(g, box, gold, -2, 0.6, 1.7, 1, 0.6, 0.6);
  } else {
    piece(g, new T.DodecahedronGeometry(2.2, 0), stone, 0, 0.6, 0, 1.3, 0.9, 1);
    piece(g, box, material(0x6b4e32), 0, 0.8, 2, 2.3, 2, 0.3);
    piece(g, box, material(0x171f23), 0, 0.8, 2.17, 1.5, 1.6, 0.05);
    for (let i = 0; i < 5; i++)
      piece(
        g,
        new T.OctahedronGeometry(0.3),
        gold,
        ((i % 3) - 1) * 0.6,
        0.35,
        2.5 + Math.floor(i / 3) * 0.6,
        1,
        0.8,
        1,
      );
  }
  // Ownership and cloth update at runtime. The rest can be drawn in material batches.
  g.remove(banner, ring);
  bakeBuildings(g);
  g.add(banner, ring);
  g.userData = { id: site.id, team, glow, ring, banner };
  return g;
}

export function makeWorld(scene: T.Scene, seed: number, sites: Site[]) {
  let n = seed;
  const rnd = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  stone.map = surfaceMap('medieval_blocks_03');
  stone.map.repeat.set(2, 2);
  stone.color.setHex(0xe1d7bc);
  stone.needsUpdate = true;
  const texture = paintValley(sites, rnd);
  const terrain = new T.PlaneGeometry(180, 140, 180, 140);
  terrain.rotateX(-Math.PI / 2);
  const vertices = terrain.attributes.position;
  for (let i = 0; i < vertices.count; i++)
    vertices.setY(i, elevation(vertices.getX(i), vertices.getZ(i)));
  terrain.computeVertexNormals();
  const ground = new T.Mesh(terrain, new T.MeshStandardMaterial({ map: texture, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const updateWater = watercourse(scene, rnd);
  growWoodland(scene, sites, rnd);
  plantFields(scene, rnd);
  for (const cap of capitals) {
    const loop = borders(cap),
      points: T.Vector3[] = [];
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length];
      for (let j = 0; j < 24; j++) {
        const x = p.x + ((q.x - p.x) * j) / 24,
          z = p.z + ((q.z - p.z) * j) / 24;
        points.push(new T.Vector3(x, elevation(x, z) + 0.07, z));
      }
    });
    const line = new T.LineLoop(
      new T.BufferGeometry().setFromPoints(points),
      new T.LineDashedMaterial({
        color: cap.tint,
        dashSize: 0.58,
        gapSize: 0.38,
        transparent: true,
        opacity: 0.25,
      }),
    );
    line.computeLineDistances();
    scene.add(line);
  }
  // Instanced woodland and escarpments: rich silhouettes at a small draw-call cost.
  const dummy = new T.Object3D();
  const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), material(0x686f60), 160);
  let rockCount = 0;
  for (let i = 0; i < 160; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 48),
      z = (rnd() < 0.5 ? -1 : 1) * (33 + rnd() * 9);
    dummy.position.set(x, 0.7, z);
    dummy.scale.set(1 + rnd() * 3, 1 + rnd() * 4, 1 + rnd() * 2);
    dummy.rotation.set(rnd(), rnd() * 6, rnd());
    dummy.updateMatrix();
    rocks.setMatrixAt(rockCount++, dummy.matrix);
  }
  rocks.count = rockCount;
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);
  const meadowGrass = meadow(scene, rnd, sites);
  riverbank(scene, rnd);
  // Wind towers on the chalk downs carry turning cloth sails.
  const sails: T.Group[] = [];
  for (const [x, z] of [
    [20, 9],
    [28, 14],
    [-32, -25],
  ]) {
    const y = elevation(x, z);
    piece(scene, cone, stone, x, y + 2.4, z, 1.6, 5.1, 1.6);
    const rotor = new T.Group();
    rotor.position.set(x, y + 4.4, z + 0.62);
    scene.add(rotor);
    sails.push(rotor);
    for (let blade = 0; blade < 4; blade++) {
      const spoke = new T.Group();
      spoke.rotation.z = (blade * Math.PI) / 2;
      rotor.add(spoke);
      piece(spoke, box, trim, 0, 1.3, 0, 0.13, 2.6, 0.13);
      piece(spoke, box, material(0xdfc9a4), 0.25, 1.65, 0.04, 0.47, 1.66, 0.065);
    }
  }
  // A ruined processional gate overlooks the playable valley.
  const gate = new T.Group();
  gate.position.set(-6, elevation(-6, -30), -30);
  scene.add(gate);
  const arch = new T.Mesh(new T.TorusGeometry(4.4, 0.72, 4, 14, Math.PI), stone);
  arch.position.y = 5.7;
  arch.castShadow = true;
  gate.add(arch);
  for (const side of [-1, 1]) {
    piece(gate, box, trim, side * 4.4, 0.35, 0, 2.9, 0.7, 3.4);
    piece(gate, box, stone, side * 4.4, 3, 0, 1.65, 5.6, 2.1);
    piece(gate, box, trim, side * 4.4, 5.6, 0, 2.2, 0.65, 2.6);
    piece(gate, box, stone, side * 6.7, 1.8, -0.5, 3.3, 3.6, 1.4);
  }
  const feather = material(0x22282c);
  feather.side = T.DoubleSide;
  const wing = new T.BufferGeometry();
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0.17, 0.55, 0.13, 0.06, 1, 0, -0.32, 0, 0, 0.17, 1, 0, -0.32, 0.36, 0, -0.19],
      3,
    ),
  );
  wing.computeVertexNormals();
  const ravens = Array.from({ length: 4 }, (_, i) => {
    const bird = new T.Group();
    const left = new T.Mesh(wing, feather),
      right = new T.Mesh(wing, feather);
    left.scale.x = -1;
    bird.add(left, right);
    piece(bird, cone, feather, 0, 0, -0.04, 0.1, 0.54, 0.13).rotation.x = Math.PI / 2;
    bird.scale.setScalar(0.8 + i * 0.08);
    scene.add(bird);
    return { bird, left, right };
  });
  return {
    quality(high: boolean) {
      meadowGrass.visible = high;
    },
    update(time: number) {
      updateWater(time);
      sails.forEach((s, i) => (s.rotation.z = time * 0.46 + i));
      ravens.forEach(({ bird, left, right }, i) => {
        const angle = time * 0.19 + i * 1.37;
        bird.position.set(
          -6 + 8 * Math.cos(angle),
          10.8 + i * 0.6 + 0.45 * Math.sin(angle * 2),
          -28 + 5 * Math.sin(angle),
        );
        bird.rotation.y = Math.atan2(-8 * Math.sin(angle), 5 * Math.cos(angle));
        const flap = 0.15 + 0.42 * Math.sin(time * 6 + i) * Math.max(0, Math.cos(angle * 1.7));
        left.rotation.z = -flap;
        right.rotation.z = flap;
      });
    },
  };
}
