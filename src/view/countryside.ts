import * as T from 'three';
import type { Site } from '../sim/types';
import { elevation } from '../sim/data';

export function creek(z: number) {
  return -48 + 4 * Math.sin(z * 0.092) + 2.3 * Math.sin(z * 0.16 + 0.7);
}
export function paintValley(sites: Site[], rnd: () => number) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1536;
  const ctx = c.getContext('2d')!;
  const px = (x: number) => ((x + 90) * c.width) / 180,
    py = (z: number) => ((70 + z) * c.height) / 140;
  ctx.fillStyle = '#658c4a';
  ctx.fillRect(0, 0, c.width, c.height);
  // Broad damp and dry patches fade into one another across political boundaries.
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * c.width,
      y = rnd() * c.height,
      r = 16 + rnd() * 94;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, ['#aeb674', '#446d41', '#6e934d', '#98ab5b'][i % 4] + 'b0');
    gradient.addColorStop(1, '#84965600');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  ctx.lineCap = 'round';
  function road(a: Site, b: Site) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      curve = Math.sin(a.x * 0.4 + b.z) * 0.12;
    for (const [width, color] of [
      [19, '#9e9e6a'],
      [14, '#b7a37d'],
      [9, '#cbbb96'],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px(a.x), py(a.z));
      ctx.quadraticCurveTo(
        px((a.x + b.x) / 2 + curve * dz),
        py((a.z + b.z) / 2 - curve * dx),
        px(b.x),
        py(b.z),
      );
      ctx.stroke();
    }
  }
  const connected = [sites[0]],
    rest = sites.slice(1);
  while (rest.length) {
    let nearest = Infinity,
      from = connected[0],
      which = 0;
    for (const a of connected)
      rest.forEach((b, i) => {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < nearest) {
          nearest = d;
          from = a;
          which = i;
        }
      });
    const [to] = rest.splice(which, 1);
    road(from, to);
    connected.push(to);
  }
  for (const site of sites) {
    const x = px(site.x),
      y = py(site.z),
      r = (site.kind === 'seat' ? 6 : site.kind === 'keep' ? 6.5 : 3) * 11;
    const yard = ctx.createRadialGradient(x, y, r * 0.46, x, y, r);
    yard.addColorStop(0, '#bba785');
    yard.addColorStop(1, '#bba78500');
    ctx.fillStyle = yard;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    // Contact shade ties the site foundations to their yards from every camera angle.
    const shade = ctx.createRadialGradient(x, y, 0, x, y, r * 0.8);
    shade.addColorStop(0, '#3e432cc0');
    shade.addColorStop(1, '#3e432c00');
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 215000; i++) {
    ctx.fillStyle = i % 3 ? '#e7dcaa2c' : '#394e352c';
    ctx.fillRect(rnd() * c.width, rnd() * c.height, 0.65 + rnd() * 2, 0.7 + rnd() * 2.8);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  // Lay fine scanned turf over the painted, world-space biome and road colors.
  const detail = new Image();
  detail.onload = () => {
    const pattern = ctx.createPattern(detail, 'repeat');
    if (!pattern) return;
    pattern.setTransform(new DOMMatrix().scale(0.15));
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.restore();
    tex.needsUpdate = true;
  };
  detail.src = '/materials/aerial_grass_rock.webp';
  return tex;
}

function leafSpray(rnd: () => number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  // Draw overlapping clusters, retaining sky holes along the crown and between the branches.
  for (let i = 0; i < 17; i++) {
    const a = rnd() * 6.28,
      r = Math.sqrt(rnd()) * 42,
      cx = 64 + r * Math.cos(a),
      cy = 62 + r * Math.sin(a);
    for (let j = 0; j < 75; j++) {
      const t = rnd() * 6.28,
        d = Math.sqrt(rnd()) * 17,
        x = cx + d * Math.cos(t),
        y = cy + d * Math.sin(t);
      ctx.fillStyle = `hsl(${61 + rnd() * 30},${30 + rnd() * 20}%,${25 + (120 - y) * 0.21 + rnd() * 19}%)`;
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + rnd() * 4, 1.4 + rnd() * 2, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function growWoodland(scene: T.Scene, sites: Site[], rnd: () => number) {
  const trees = new T.Group();
  const stems = new T.InstancedMesh(
    new T.CylinderGeometry(0.11, 0.19, 1, 6),
    new T.MeshStandardMaterial({ color: 0x62503a }),
    1450,
  );
  const sprays = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshStandardMaterial({
      map: leafSpray(rnd),
      side: T.DoubleSide,
      alphaTest: 0.48,
      roughness: 1,
    }),
    4500,
  );
  const o = new T.Object3D(),
    col = new T.Color();
  let stem = 0,
    spray = 0;
  for (let i = 0; i < 1450 && stem + 4 <= stems.instanceMatrix.count; i++) {
    const x = rnd() * 124 - 62,
      z = rnd() * 92 - 46;
    const fringe = Math.abs(x) > 47 || Math.abs(z) > 30;
    const clusters = Math.sin(x * 0.28 + z * 0.12) + Math.cos(z * 0.42 - x * 0.14);
    if (
      (!fringe && clusters < 0.95) ||
      Math.abs(x - creek(z)) < 1.65 ||
      sites.some(
        (s) =>
          Math.hypot(x - s.x, z - s.z) < (s.kind === 'keep' ? 8 : s.kind === 'seat' ? 6.6 : 3.9),
      )
    )
      continue;
    const y = elevation(x, z),
      k = 0.61 + rnd() * 0.65;
    o.rotation.set(0, rnd() * 6, 0);
    o.position.set(x, y + 1.42 * k, z);
    o.scale.set(k, 2.85 * k, k);
    o.updateMatrix();
    stems.setMatrixAt(stem++, o.matrix);
    const tint = rnd();
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094 + i,
        dx = Math.cos(a) * 0.93 * k,
        dz = Math.sin(a) * 0.93 * k;
      const cy = y + (2.35 + j * 0.45) * k;
      o.position.set(x + dx * 0.5, cy - 0.56 * k, z + dz * 0.5);
      o.rotation.set(Math.cos(a) * 0.57, a, Math.sin(a) * 0.57);
      o.scale.set(0.7 * k, 1.7 * k, 0.7 * k);
      o.updateMatrix();
      stems.setMatrixAt(stem++, o.matrix);
      for (let f = 0; f < 4; f++) {
        o.position.set(x + dx, cy + (f === 3 ? 0.3 : 0) * k, z + dz);
        o.rotation.set(f === 3 ? -1.12 : -0.24 - rnd() * 0.3, a + f * 1.05, 0);
        o.scale.set(3.45 * k, 3.35 * k, k);
        o.updateMatrix();
        sprays.setMatrixAt(spray, o.matrix);
        col.setRGB(0.64 + tint * 0.32, 0.72 + tint * 0.24, 0.62 + tint * 0.23);
        sprays.setColorAt(spray++, col);
      }
    }
  }
  stems.count = stem;
  sprays.count = spray;
  stems.castShadow = sprays.castShadow = stems.receiveShadow = sprays.receiveShadow = true;
  trees.add(stems, sprays);
  scene.add(trees);
}

export function watercourse(scene: T.Scene, rnd: () => number) {
  const verts = [],
    colors = [],
    index = [];
  for (let i = 0; i <= 320; i++) {
    const z = -70 + (140 * i) / 320,
      x = creek(z),
      w = 1.4 + 0.4 * Math.sin(z * 0.25);
    for (const side of [-1, -0.82, -0.42, 0.42, 0.82, 1]) {
      const xx = x + w * side;
      verts.push(xx, elevation(xx, z) + 0.08, z);
      const col = new T.Color(
        Math.abs(side) === 1 ? 0xb1ab78 : Math.abs(side) > 0.8 ? 0x76a997 : 0x3a807a,
      );
      colors.push(col.r, col.g, col.b);
    }
    if (i)
      for (let j = 0; j < 5; j++) {
        const n = (i - 1) * 6 + j;
        index.push(n, n + 6, n + 1, n + 1, n + 6, n + 7);
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
  const rippleGeo = new T.BufferGeometry(),
    rips = [];
  for (let i = 0; i < 840; i++) {
    const z = rnd() * 110 - 55,
      x = creek(z) + (rnd() - 0.5) * 2,
      y = elevation(x, z) + 0.1;
    rips.push(x, y, z, x + 0.09 + rnd() * 0.22, y, z + 0.025);
  }
  rippleGeo.setAttribute('position', new T.Float32BufferAttribute(rips, 3));
  const glints = new T.LineSegments(
    rippleGeo,
    new T.LineBasicMaterial({ color: 0xd3f0cf, transparent: true, opacity: 0.45 }),
  );
  scene.add(glints);
  return (t: number) => {
    glints.position.z = 0.12 * Math.sin(t * 0.67);
    glints.material.opacity = 0.32 + 0.1 * Math.sin(t * 0.94);
  };
}

export function plantFields(scene: T.Scene, rnd: () => number) {
  const grain = new T.InstancedMesh(new T.PlaneGeometry(0.38, 0.84), wheatMaterial(rnd), 2800);
  const rails = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x807052 }),
    300,
  );
  const soil = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x7f6240 }),
    100,
  );
  const o = new T.Object3D();
  let stalk = 0,
    wood = 0,
    beds = 0;
  for (const [cx, cz, angle] of [
    [-27, 9, 0.14],
    [-22, 11, 0.14],
    [24, -9, -0.18],
    [19, -9, -0.18],
    [-11, -26, 0.1],
    [35, 24, -0.24],
  ]) {
    function place(
      batch: T.InstancedMesh,
      i: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      lean = 0,
    ) {
      const xx = cx + x * Math.cos(angle) + z * Math.sin(angle),
        zz = cz - x * Math.sin(angle) + z * Math.cos(angle);
      o.position.set(xx, elevation(xx, zz) + y, zz);
      o.rotation.set(0, angle, lean);
      o.scale.set(w, h, d);
      o.updateMatrix();
      batch.setMatrixAt(i, o.matrix);
    }
    for (let row = 0; row < 8; row++) {
      const x = (row - 3.5) * 0.47;
      place(soil, beds++, x, 0.035, 0, 0.44, 0.08, 4.3);
      for (let i = 0; i < 42; i++) {
        place(
          grain,
          stalk,
          x + (rnd() - 0.5) * 0.34,
          0.34,
          (i / 42 - 0.5) * 4.1,
          0.8 + rnd(),
          0.8 + rnd() * 0.55,
          1,
          rnd() * 0.23,
        );
        grain.setColorAt(
          stalk++,
          new T.Color().setHSL(0.115, 0.14, 0.74 + rnd() * 0.21, T.SRGBColorSpace),
        );
      }
    }
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i += 2) place(rails, wood++, 2.12 * side, 0.42, i, 0.14, 0.84, 0.14);
      for (const y of [0.26, 0.64]) place(rails, wood++, 2.12 * side, y, 0, 0.11, 0.11, 4.3);
    }
  }
  grain.count = stalk;
  rails.count = wood;
  soil.count = beds;
  for (const batch of [grain, rails, soil]) {
    batch.receiveShadow = true;
    scene.add(batch);
  }
  rails.castShadow = true;
}

// A transparent tuft carries many tapered blades in a single instance.
function wheatMaterial(rnd: () => number) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    const x = 6 + rnd() * 114,
      tip = x + (rnd() - 0.5) * 34,
      y = 10 + rnd() * 70;
    ctx.fillStyle = `hsl(${40 + rnd() * 9},58%,${32 + rnd() * 23}%)`;
    ctx.beginPath();
    ctx.moveTo(x - 2, 128);
    ctx.quadraticCurveTo(x, 96, tip, y);
    ctx.quadraticCurveTo(x + 3, 100, x + 2, 128);
    ctx.fill();
    {
      ctx.fillStyle = '#dcbc70';
      for (let j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.ellipse(
          tip + ((j % 2) - 0.5) * 3,
          y - j * 2,
          1.6,
          4,
          j % 2 ? 0.46 : -0.46,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({
    map: tex,
    side: T.DoubleSide,
    alphaTest: 0.36,
    roughness: 1,
  });
}
export function meadow(scene: T.Scene, rnd: () => number, sites: Site[]) {
  // Solid tapered blades retain their silhouette when a tuft covers just a few pixels.
  const pos: number[] = [],
    colors: number[] = [];
  for (let j = 0; j < 18; j++) {
    const a = rnd() * 6.28,
      r = Math.sqrt(rnd()) * 0.58,
      x = r * Math.cos(a),
      z = r * Math.sin(a),
      w = 0.017 + rnd() * 0.017;
    const h = 0.26 + rnd() * 0.38;
    pos.push(x - w, 0, z, x + w, 0, z + 0.02, x + 0.14 * Math.cos(a), h, z + 0.13 * Math.sin(a));
    const base = new T.Color(0x788947),
      tip = new T.Color(0xb6b76d);
    for (const c of [base, base, tip]) colors.push(c.r, c.g, c.b);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const batch = new T.InstancedMesh(
      geo,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      8500,
    ),
    o = new T.Object3D();
  let count = 0;
  for (let i = 0; i < 8500; i++) {
    const x = rnd() * 106 - 53,
      z = rnd() * 72 - 36;
    if (
      Math.abs(x - creek(z)) < 1.6 ||
      sites.some(
        (s) =>
          Math.hypot(s.x - x, s.z - z) < (s.kind === 'keep' ? 5 : s.kind === 'seat' ? 4.5 : 2.2),
      )
    )
      continue;
    const patch = (Math.sin(x * 0.78 + Math.sin(z * 0.54)) * Math.cos(z * 0.66) + 1) / 2;
    const k = 0.22 + 0.75 * patch;
    o.position.set(x, elevation(x, z) - 0.025, z);
    o.rotation.set(-0.16, rnd() * Math.PI, 0);
    o.scale.set(k, k * 0.85, k);
    o.updateMatrix();
    batch.setMatrixAt(count++, o.matrix);
  }
  batch.count = count;
  batch.receiveShadow = true;
  scene.add(batch);
  return batch;
}

export function riverbank(scene: T.Scene, rnd: () => number) {
  const batch = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ color: 0xb6b3a3, roughness: 1 }),
    460,
  );
  const o = new T.Object3D();
  for (let i = 0; i < 460; i++) {
    const z = rnd() * 110 - 55,
      k = 0.08 + rnd() ** 2 * 0.47;
    const x = creek(z) + (i % 2 ? 1 : -1) * (1.5 + 0.4 * Math.sin(z * 0.25) + rnd() * 0.42);
    o.position.set(x, elevation(x, z) + 0.06, z);
    o.scale.set(k * 1.45, k * 0.68, k);
    o.rotation.set(rnd() * 0.4, rnd() * 3, rnd() * 0.5);
    o.updateMatrix();
    batch.setMatrixAt(i, o.matrix);
    batch.setColorAt(i, new T.Color().setScalar(0.45 + rnd() * 0.49));
  }
  batch.receiveShadow = batch.castShadow = true;
  scene.add(batch);
}
