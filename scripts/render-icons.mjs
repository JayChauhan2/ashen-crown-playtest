// Bake the actual company miniatures with studio lighting for the recruitment dock.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5180/@vite/client');
  const images = await page.evaluate(async () => {
    const { company } = await import('/src/view/companies.ts');
    const T = await import('/node_modules/.vite/deps/three.js');
    const r = new T.WebGLRenderer({ antialias: true, alpha: true });
    r.setSize(192, 192);
    r.setClearColor(0, 0);
    const results = {};
    for (const kind of [
      'warden',
      'kiln',
      'moth',
      'commander',
      'gold',
      'stone',
      'timber',
      'sound',
      'quality',
      'help',
      'pause',
      'home',
      'crown',
    ]) {
      const scene = new T.Scene(),
        actor = ['warden', 'kiln', 'moth', 'commander'].includes(kind)
          ? company(kind, 0x43a898)
          : { root: new T.Group() };
      const add = (shape, tone, x, y, z, sx, sy, sz) => {
        const mesh = new T.Mesh(
          shape,
          new T.MeshStandardMaterial({
            color: tone,
            roughness: 0.4,
            metalness: 0.26,
            flatShading: true,
          }),
        );
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        actor.root.add(mesh);
        return mesh;
      };
      const block = new T.BoxGeometry(),
        ring = new T.CylinderGeometry(1, 1, 1, 14),
        gem = new T.OctahedronGeometry(),
        gold = 0xdfa53b;
      if (kind === 'gold')
        for (let i = 0; i < 7; i++)
          add(
            ring,
            gold,
            i < 4 ? -0.38 : 0.38,
            0.42 + (i % 4) * 0.23,
            i < 4 ? -0.16 : 0.18,
            0.67,
            0.2,
            0.67,
          );
      if (kind === 'timber')
        for (let i = 0; i < 3; i++) {
          const x = i === 2 ? 0 : (i - 0.5) * 0.84,
            y = i === 2 ? 1.28 : 0.55;
          add(ring, 0x8f5131, x, y, 0, 0.47, 1.65, 0.47).rotation.x = Math.PI / 2;
          add(ring, 0xd8aa67, x, y, 0.84, 0.39, 0.05, 0.39).rotation.x = Math.PI / 2;
        }
      if (kind === 'stone')
        for (let i = 0; i < 3; i++)
          add(
            block,
            0xb4b4a7,
            i === 2 ? 0 : (i - 0.5) * 0.98,
            i === 2 ? 1.46 : 0.64,
            0,
            0.92,
            0.78,
            1.22,
          );
      if (kind === 'pause')
        for (const x of [-0.45, 0.45]) add(block, gold, x, 1.22, 0, 0.54, 1.78, 0.47);
      if (kind === 'quality') {
        add(gem, 0x51b9af, 0, 1.42, 0, 0.88, 1.04, 0.88);
        add(ring, gold, 0, 0.56, 0, 0.68, 0.23, 0.68);
      }
      if (kind === 'sound') {
        add(new T.CylinderGeometry(0.82, 0.18, 1.4, 14), gold, 0, 1.25, 0, 1, 1, 1).rotation.z =
          -0.95;
        add(ring, 0x77552f, -0.67, 0.76, 0, 0.24, 0.55, 0.24).rotation.z = -0.95;
      }
      if (kind === 'help') {
        for (const x of [-0.5, 0.5])
          add(block, 0xe9d7aa, x, 1.03, 0, 0.96, 0.22, 1.58).rotation.z = x * 0.33;
        add(block, 0x775037, 0, 0.85, 0, 2.04, 0.18, 1.7);
      }
      if (kind === 'home') {
        add(block, 0xe2d0aa, 0, 0.93, 0, 1.43, 1.25, 1.33);
        add(new T.ConeGeometry(1.35, 1.1, 4), 0x398c84, 0, 2, 0, 1, 1, 1).rotation.y = Math.PI / 4;
        add(block, 0x674f40, 0, 0.74, 0.69, 0.43, 0.84, 0.08);
      }
      if (kind === 'crown') {
        add(ring, gold, 0, 0.93, 0, 1, 0.57, 1);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          add(gem, gold, 0.78 * Math.sin(a), 1.55, 0.78 * Math.cos(a), 0.33, 0.67, 0.33);
        }
        add(gem, 0xc4533e, 0, 1.06, 1, 0.24, 0.28, 0.12);
      }
      scene.add(actor.root);
      const aim = kind === 'moth' ? 0.05 : kind === 'kiln' ? 0.75 : 1.22;
      const extent = kind === 'moth' ? 1.75 : 1.55;
      const camera = new T.OrthographicCamera(-extent, extent, extent, -extent, 0.1, 30);
      camera.position.set(3, aim + 1.8, 4.8);
      camera.lookAt(0, aim, 0);
      scene.add(new T.HemisphereLight(0xffedcf, 0x647357, 1.6));
      const key = new T.DirectionalLight(0xffdeb5, 3.4);
      key.position.set(-3, 5, 5);
      scene.add(key);
      const rim = new T.DirectionalLight(0x9fddea, 2);
      rim.position.set(3, 3, -4);
      scene.add(rim);
      r.render(scene, camera);
      results[kind] = r.domElement.toDataURL('image/png').split(',')[1];
    }
    return results;
  });
  await mkdir('public/companies', { recursive: true });
  for (const [kind, data] of Object.entries(images))
    await writeFile('public/companies/' + kind + '.png', Buffer.from(data, 'base64'));
} finally {
  await browser.close();
}
