import type { Pos, Site } from './types';
export const capitals = [
  {
    id: 'redreach',
    name: 'Redreach',
    x: -37,
    z: -18,
    craft: 'Siege guild',
    benefit: 'Companies deal 35% more damage to keeps.',
    tint: 0xa44d34,
  },
  {
    id: 'elderfen',
    name: 'Elderfen',
    x: -12,
    z: -19,
    craft: 'Road wardens',
    benefit: 'Companies travel 18% faster.',
    tint: 0x4c7256,
  },
  {
    id: 'glasscourt',
    name: 'Glasscourt',
    x: 3,
    z: -2,
    craft: 'Glassworks',
    benefit: 'Kiln blasts reach 4.8 metres.',
    tint: 0x3f7984,
  },
  {
    id: 'saltmere',
    name: 'Saltmere',
    x: 13,
    z: 20,
    craft: 'Field surgeons',
    benefit: 'Companies recover twice as quickly at camps and keeps.',
    tint: 0xad9454,
  },
  {
    id: 'highmere',
    name: 'Highmere',
    x: 37,
    z: 18,
    craft: 'Guild academy',
    benefit: 'Reinforcements train 20% faster.',
    tint: 0x786d88,
  },
];
export function district(pos: Pos) {
  return capitals.reduce((best, next) =>
    (pos.x - next.x) ** 2 + (pos.z - next.z) ** 2 < (pos.x - best.x) ** 2 + (pos.z - best.z) ** 2
      ? next
      : best,
  );
}
// Clip borders to the perpendicular bisectors between neighboring capitals.
export function borders(capital: (typeof capitals)[number]) {
  let polygon: Pos[] = [
    { x: -47, z: -32 },
    { x: 47, z: -32 },
    { x: 47, z: 32 },
    { x: -47, z: 32 },
  ];
  for (const other of capitals) {
    if (other === capital) continue;
    const dx = other.x - capital.x,
      dz = other.z - capital.z;
    const signed = (p: Pos) =>
      (p.x - (other.x + capital.x) / 2) * dx + (p.z - (other.z + capital.z) / 2) * dz;
    const clipped: Pos[] = [];
    polygon.forEach((p, i) => {
      const q = polygon[(i + 1) % polygon.length],
        a = signed(p),
        b = signed(q);
      if (a <= 0) clipped.push(p);
      if (a <= 0 !== b <= 0) {
        const t = a / (a - b);
        clipped.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
      }
    });
    polygon = clipped;
  }
  return polygon;
}
export function annex(capital: Site, sites: Site[]) {
  for (const site of sites)
    if (site.owner === 'neutral' && site.kind !== 'seat' && district(site).id === capital.id) {
      site.owner = capital.owner;
      site.capture = 0;
      site.capturing = null;
    }
}
