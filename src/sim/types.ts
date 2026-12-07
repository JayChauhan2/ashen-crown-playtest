import type { Impression, RoyalMemory } from './royal-memory';
import type { Audience, Court, CourtTerm, Region, Ruler } from './courts';
import type { Agreement, Draft, Term } from './treaties';
export type Side = 'player' | 'enemy';
export type Owner = Side | 'neutral';
export type Kind = 'warden' | 'kiln' | 'moth' | 'commander';
export type Pos = { x: number; z: number };
export type Order = { type: 'move' | 'attack'; pos: Pos; target?: string; automatic?: boolean };
export type Unit = Pos & {
  id: string;
  side: Side;
  kind: Kind;
  hp: number;
  maxHp: number;
  cooldown: number;
  orders: Order[];
  path: Pos[];
  attackTarget: string | null;
  facing: number;
  moving: boolean;
  lastHit: number;
  abilityReady: number;
};
export type SiteKind = 'keep' | 'mine' | 'forge' | 'seat' | 'mill' | 'quarry';
export type Site = Pos & {
  id: string;
  name: string;
  kind: SiteKind;
  owner: Owner;
  hp: number;
  maxHp: number;
  capture: number;
  capturing: Side | null;
  charter?: 'market' | 'foundry';
  queue: Kind[];
  training: number;
  rally: Pos;
};
export type GameEvent = {
  id: number;
  tick: number;
  type: string;
  side?: Side;
  pos?: Pos;
  target?: string;
  text?: string;
  amount?: number;
  audience?: Audience;
  speaker?: Ruler;
};
export type Proposal = {
  id: number;
  type: 'truce' | 'bribe' | 'timber' | 'cession';
  site?: string;
  cost: number;
  duration: number;
  expires: number;
};
export type Pact = { until: number; kind: 'truce' | 'pledge'; site?: string };
export type Command =
  | { type: 'order'; ids: string[]; pos: Pos; attack?: boolean; queue?: boolean; target?: string }
  | { type: 'recruit'; kind: Kind }
  | { type: 'ability'; id: string }
  | { type: 'rally'; pos: Pos }
  | {
      type: 'letter';
      message: string;
      reply: string;
      terms: Term[];
      withdraw: boolean;
      impression?: Impression;
    }
  | {
      type: 'court-letter';
      audience: Region | 'all';
      impression?: Impression;
      message: string;
      replies: { speaker: Ruler; reply: string }[];
      terms: CourtTerm[];
      withdraw: boolean;
    }
  | { type: 'court-sign' | 'court-decline'; audience: Region; id: number }
  | { type: 'sign'; id: number }
  | { type: 'dismiss-draft' }
  | { type: 'chat'; text: string }
  | { type: 'council'; action: string; reply: string; message: string }
  | { type: 'charter'; site: string; kind: 'market' | 'foundry' }
  | { type: 'envoy'; site: string }
  | { type: 'camp'; id: string }
  | { type: 'accept'; proposal: number }
  | { type: 'decline' }
  | { type: 'surrender' };
export type RecordEntry = { tick: number; side: Side; command: Command };
export type PlayerModel = {
  aggression: number;
  diversity: number;
  repetition: number;
  spending: number;
  diplomacy: number;
  confidence: number;
  state: 'exploring' | 'pressing' | 'holding' | 'struggling' | 'dominating';
};
export type Frame = {
  tick: number;
  playerPower: number;
  enemyPower: number;
  playerSites: number;
  enemySites: number;
  playerIncome: number;
  enemyIncome: number;
  playerScore: number;
  enemyScore: number;
  tension: number;
  targetTension: number;
  contested: number;
  phase: string;
};
export type Intervention = {
  id: number;
  kind: 'cache';
  pos: Pos;
  announced: number;
  arrives: number;
  expires: number;
  status: 'warning' | 'active' | 'claimed' | 'expired';
  claimant?: Side;
  progress: number;
  occupying?: Side;
  before: number;
  outcome?: number;
};
export type State = {
  version: 1;
  seed: number;
  rng: number;
  tick: number;
  nextId: number;
  units: Unit[];
  sites: Site[];
  timber: Record<Side, number>;
  stone: Record<Side, number>;
  gold: Record<Side, number>;
  score: Record<Side, number>;
  spent: Record<Side, number>;
  kills: Record<Side, number>;
  losses: Record<Side, number>;
  winner: Side | 'draw' | null;
  events: GameEvent[];
  journal: RecordEntry[];
  trust: number;
  grievance: number;
  pact: Pact | null;
  draft: Draft | null;
  agreements: Agreement[];
  courts: Record<Region, Court>;
  memory: RoyalMemory;
  proposal: Proposal | null;
  truceReady: number;
  ai: {
    target: string;
    nextPlan: number;
    nextRecruit: number;
    nextVoice: number;
    focusUntil: number;
    doctrine: string;
  };
  director: {
    budget: number;
    nextCheck: number;
    events: Intervention[];
    decisions: {
      tick: number;
      status: 'executed' | 'rejected';
      kind: 'cache';
      reason: string;
      propensity: number;
      pos?: Pos;
    }[];
  };
  frames: Frame[];
  model: PlayerModel;
  options: {
    practice?: boolean;
    legacyLetters?: boolean;
    legacyMemory?: boolean;
    ai: boolean;
    director: boolean;
    initialTrust: number;
    initialGrievance: number;
  };
};
