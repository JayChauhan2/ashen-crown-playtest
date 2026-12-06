import type { Kind, Pos, Side } from './types';
export const DT = 0.1;
export const TICKS_PER_SECOND = 10;
export const LIMIT = 6000;
export const SCORE_TO_WIN = 45;
export const ARMY_CAP = 18;
export const STATS: Record<
  Kind,
  {
    name: string;
    hp: number;
    speed: number;
    range: number;
    damage: number;
    cooldown: number;
    cost: number;
    train: number;
    members: number;
    description: string;
  }
> = {
  warden: {
    name: 'Stonebinders',
    hp: 180,
    speed: 3.1,
    range: 2.4,
    damage: 18,
    cooldown: 1.25,
    cost: 45,
    train: 9,
    members: 3,
    description: 'Raise field camps. Their stone fists break city gates.',
  },
  kiln: {
    name: 'Kiln crews',
    hp: 100,
    speed: 3.3,
    range: 10,
    damage: 13,
    cooldown: 1.65,
    cost: 55,
    train: 11,
    members: 2,
    description: 'Lob firepots that scorch nearby enemies.',
  },
  moth: {
    name: 'Lantern moths',
    hp: 230,
    speed: 5.1,
    range: 2.8,
    damage: 26,
    cooldown: 1.6,
    cost: 80,
    train: 15,
    members: 3,
    description: 'Fly quickly between borders. Claim land twice as fast.',
  },
  commander: {
    name: 'Commander',
    hp: 330,
    speed: 3.8,
    range: 3,
    damage: 28,
    cooldown: 1.25,
    cost: 120,
    train: 25,
    members: 1,
    description: 'Rally heals nearby allies. 35 second cooldown.',
  },
};
export const MATERIAL_COST = {
  warden: { timber: 0, stone: 8 },
  kiln: { timber: 10, stone: 4 },
  moth: { timber: 12, stone: 0 },
  commander: { timber: 0, stone: 0 },
};
export const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player');
export const distance = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const walkable = (p: Pos) => Math.abs(p.x) <= 47 && Math.abs(p.z) <= 32;
export const elevation = (x: number, z: number) =>
  0.6 +
  1.4 * Math.exp(-((x - 16) ** 2 + (z + 12) ** 2) / 170) +
  1.6 * Math.exp(-((x + 22) ** 2 + (z - 10) ** 2) / 220) +
  0.35 * Math.sin(z * 0.12) * Math.cos(x * 0.09);
