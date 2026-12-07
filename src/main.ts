import { openRoyalArchive } from './ui/memory-store';
import { courtLetter } from './ai/court-letters';
import { FieldSchool } from './ui/field-school';
import { letter } from './ai/letters';
import './style.css';
import { council } from './ai/council';
import { command, exportReplay, step } from './sim/engine';
import { createState } from './sim/state';
import { distance, DT } from './sim/data';
import type { Command, Pos, State } from './sim/types';
import { Battlefield } from './view/renderer';
import { HUD } from './ui/hud';

let archive: Awaited<ReturnType<typeof openRoyalArchive>>;
const app = document.querySelector<HTMLDivElement>('#app')!;
let state: State, field: Battlefield, hud: HUD;
let selected = new Set<string>(),
  paused = true,
  started = false,
  highQuality: boolean | undefined,
  saved = false;
let school: FieldSchool | undefined;
let mode: '' | 'move' | 'attack' | 'rally' = '';
let accumulator = 0,
  lastTime = performance.now(),
  uiTime = 0;
const keys = new Set<string>(),
  groups = new Map<string, string[]>();
let cleanupInput = () => {};

let pending: AbortController | undefined;
let mailInFlight = false;
let nextCouncil = 300;
async function consult(message: string) {
  if (pending && message && mailInFlight) {
    hud.toast('Your courier is already carrying a letter.');
    return;
  }
  if (pending && !message) return;
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  mailInFlight = !!message;
  const audience = message ? hud.audience : 'veyra';
  const offerId = () =>
    audience === 'veyra'
      ? (state.draft?.id ?? state.proposal?.id)
      : audience === 'all'
        ? undefined
        : state.courts[audience].draft?.id;
  const match = state,
    when = state.tick,
    offer = offerId();
  if (message) {
    hud.courier(true, message);
    school?.observe('letter');
  }
  try {
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(message ? 90000 : 6000),
    ]);
    const response: Command = message
      ? audience === 'veyra'
        ? await letter(state, message, signal)
        : await courtLetter(state, audience, message, signal)
      : { type: 'council', message: '', ...(await council(state, '', signal)) };
    if (match !== state || controller.signal.aborted || state.winner) return;
    if (offerId() !== offer || (!message && state.tick - when > 80)) {
      if (message) hud.toast('The previous draft expired. Send the revision again.');
      return;
    }
    const error = command(state, 'enemy', response);
    if (error) hud.toast(error);
    archive.save(state);
  } catch {
    if (match === state && !controller.signal.aborted && message)
      if (audience !== 'veyra')
        hud.toast('The courier returned without an answer. Send the letter again.');
      else
        command(state, 'enemy', {
          type: 'letter',
          message,
          reply: 'My courier returned without a reply. Please send your letter again.',
          terms: [],
          withdraw: false,
        });
  } finally {
    if (pending === controller) {
      pending = undefined;
      mailInFlight = false;
      if (message) hud.courier(false);
    }
  }
}

function send(c: Command) {
  if (c.type === 'chat' && hud.audience !== 'veyra') {
    const audience = hud.audience;
    const d = audience === 'all' ? null : state.courts[audience].draft;
    const answer = c.text.trim();
    if (
      audience !== 'all' &&
      d &&
      /^(yes|agreed|i accept|deal|accept|sign|i agree)[.!]?$/i.test(answer)
    )
      c = { type: 'court-sign', audience, id: d.id };
    else if (audience !== 'all' && d && /^(no|decline|refuse|no deal)[.!]?$/i.test(answer))
      c = { type: 'court-decline', audience, id: d.id };
    else {
      void consult(answer);
      return;
    }
  }
  if (c.type === 'chat') {
    if (
      state.draft &&
      /^(yes|agreed|i accept|deal|accept|sign|i agree|i accept your terms)[.!]?$/i.test(
        c.text.trim(),
      )
    )
      c = { type: 'sign', id: state.draft.id };
    else if (state.draft && /^(no|refuse|decline|no deal)[.!]?$/i.test(c.text.trim()))
      c = { type: 'dismiss-draft' };
    else if (state.proposal && /^(yes|agreed|i accept|deal|accept)[.!]?$/i.test(c.text.trim()))
      c = { type: 'accept', proposal: state.proposal.id };
    else if (state.proposal && /^(no|refuse|decline|no deal)[.!]?$/i.test(c.text.trim()))
      c = { type: 'decline' };
    else {
      void consult(c.text);
      return;
    }
  }
  const error = command(state, 'player', c);
  if (error) hud.toast(error);
  else
    school?.observe(
      c.type === 'camp' || c.type === 'ability' || (c.type === 'order' && c.attack)
        ? 'fieldcraft'
        : c.type,
    );
  archive.save(state);
  hud.update(state, selected, paused, field.pan, field.zoom);
}
function setMode(value: typeof mode) {
  mode = value;
  hud.setMode(mode);
}
function selectCommander() {
  const hero = state.units.find((u) => u.side === 'player' && u.kind === 'commander');
  if (hero) {
    selected = new Set([hero.id]);
    field.focus(hero);
  } else hud.toast('Your commander has fallen. Use Recall Commander to recruit another.');
}
function saveReplay() {
  const data = { ...exportReplay(state) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `ashen-crown-${state.seed}-${state.tick}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  hud.toast('Replay saved.');
}
function setup(seed = 17, quickStart = false, practice = false) {
  archive.save(state);
  archive.start();
  pending?.abort();
  pending = undefined;
  mailInFlight = false;
  nextCouncil = 300;
  cleanupInput();
  field?.dispose();
  hud?.dispose();
  app.replaceChildren();
  let memory: Partial<State['options']> = {};
  try {
    const last = JSON.parse(localStorage.getItem('ashen-crown.last-battle') ?? 'null');
    if (last && Number.isFinite(last.trust) && Number.isFinite(last.grievance))
      memory = { initialTrust: last.trust, initialGrievance: last.grievance * 0.7 };
  } catch {
    /* An unavailable or corrupt profile starts fresh. */
  }
  school = undefined;
  state = createState(
    seed,
    practice ? { practice: true, ai: false, director: false } : memory,
    practice ? [] : archive.history,
  );
  selected = new Set();
  groups.clear();
  keys.clear();
  saved = false;
  mode = '';
  accumulator = 0;
  started = false;
  paused = true;
  const host = document.createElement('div');
  host.className = 'battlefield';
  app.append(host);
  try {
    field = new Battlefield(host, state, (id) => {
      hud.inspect(id);
      school?.observe('inspect');
    });
  } catch (error) {
    app.innerHTML =
      '<div style="padding:50px;font:18px Arial;color:#eee">This battlefield needs WebGL. Enable browser graphics acceleration and reload.</div>';
    throw error;
  }
  hud = new HUD(
    app,
    {
      send,
      mode: setMode,
      practice: () => setup(seed, true, true),
      start: () => {
        started = true;
        paused = false;
        field.audio.start();
        selected = new Set(state.units.filter((u) => u.side === 'player').map((u) => u.id));
      },
      pause: () => {
        if (started && !state.winner) {
          paused = !paused;
          accumulator = 0;
        }
      },
      help: () => {
        if (started) paused = true;
      },
      restart: () => setup(crypto.getRandomValues(new Uint32Array(1))[0], true),
      focus: (p) => field.focus(p),
      selectAll: () => {
        selected = new Set(state.units.filter((u) => u.side === 'player').map((u) => u.id));
      },
      selectCommander,
      sound: () => {
        field.audio.toggle();
        return field.audio.enabled;
      },
      quality: () => {
        highQuality = !highQuality;
        field.quality(highQuality);
        return highQuality;
      },
      export: saveReplay,
    },
    state.sites,
  );
  if (practice) {
    school = new FieldSchool(hud.root, () => setup(seed, true));
    hud.root.classList.add('practice');
    hud.$('#atlas-open').addEventListener('click', () => school?.observe('atlas'));
  }
  highQuality ??= !field.softwareRendering;
  field.quality(highQuality);
  attachInput();
  if (quickStart) hud.$('#begin').click();
  if (import.meta.env.DEV) {
    // A deliberate automation surface: tests use real commands and the same tick.
    (window as unknown as { __ASHEN__: unknown }).__ASHEN__ = {
      snapshot: () => structuredClone(state),
      command: send,
      advance: (ticks: number) => {
        step(state, Math.min(6000, Math.max(0, Math.floor(ticks))));
        hud.update(state, selected, paused, field.pan, field.zoom);
      },
      select: (ids: string[]) => {
        selected = new Set(
          ids.filter((id) => state.units.some((u) => u.id === id && u.side === 'player')),
        );
      },
      focus: (p: Pos) => field.focus(p),
      screen: (p: Pos) => field.screen(p),
      reset: (seed: number) => setup(seed, true),
      replay: () => exportReplay(state),
      diagnostics: () => ({
        drawCalls: field.renderer.info.render.calls,
        triangles: field.renderer.info.render.triangles,
        geometries: field.renderer.info.memory.geometries,
      }),
    };
  }
}
function attachInput() {
  const canvas = field.renderer.domElement;
  const abort = new AbortController(),
    signal = abort.signal;
  let drag: {
    x: number;
    y: number;
    button: number;
    lastX: number;
    lastY: number;
    shift: boolean;
    touch: boolean;
  } | null = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      field.zoomBy(-e.deltaY * 0.001);
    },
    { passive: false, signal },
  );
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!started || state.winner) return;
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      drag = {
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        button: e.button,
        shift: e.shiftKey,
        touch: e.pointerType === 'touch',
      };
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag) return;
      if (drag.button === 1) {
        field.panBy(
          ((drag.lastX - e.clientX) * 0.085) / field.zoom,
          ((drag.lastY - e.clientY) * 0.11) / field.zoom,
        );
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
      } else if (
        drag.button === 0 &&
        Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7 &&
        !mode
      ) {
        const box = hud.$('#drag-box');
        box.hidden = false;
        Object.assign(box.style, {
          left: `${Math.min(e.clientX, drag.x)}px`,
          top: `${Math.min(e.clientY, drag.y)}px`,
          width: `${Math.abs(e.clientX - drag.x)}px`,
          height: `${Math.abs(e.clientY - drag.y)}px`,
        });
      }
    },
    { signal },
  );
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const start = drag;
      drag = null;
      hud.$('#drag-box').hidden = true;
      if (!start || start.button === 1) return;
      const pos = field.worldAt(e.clientX, e.clientY);
      if (!pos) return;
      if (start.button === 0 && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7 && !mode) {
        if (!start.shift) selected.clear();
        for (const u of state.units.filter((u) => u.side === 'player')) {
          const p = field.screen(u, 1);
          if (
            p.x >= Math.min(start.x, e.clientX) &&
            p.x <= Math.max(start.x, e.clientX) &&
            p.y >= Math.min(start.y, e.clientY) &&
            p.y <= Math.max(start.y, e.clientY)
          )
            selected.add(u.id);
        }
        return;
      }
      const hit = state.units
        .map((u) => ({ u, p: field.screen(u, 1) }))
        .filter(({ p }) => Math.hypot(p.x - e.clientX, p.y - e.clientY) < 23)
        .sort(
          (a, b) =>
            Math.hypot(a.p.x - e.clientX, a.p.y - e.clientY) -
            Math.hypot(b.p.x - e.clientX, b.p.y - e.clientY),
        )[0]?.u;
      if (mode === 'rally') {
        send({ type: 'rally', pos });
        setMode('');
        return;
      }
      if (
        start.button === 2 ||
        mode ||
        (start.touch && selected.size && (!hit || hit.side === 'enemy'))
      ) {
        const keep = state.sites.find(
          (t) => t.kind === 'keep' && t.owner === 'enemy' && distance(t, pos) < 4,
        );
        send({
          type: 'order',
          ids: [...selected],
          pos,
          attack: mode === 'attack' || hit?.side === 'enemy' || !!keep,
          queue: start.shift,
          target: hit?.side === 'enemy' ? hit.id : keep?.id,
        });
        setMode('');
        return;
      }
      if (!start.shift) selected.clear();
      if (hit?.side === 'player') {
        if (start.shift && selected.has(hit.id)) selected.delete(hit.id);
        else selected.add(hit.id);
      }
    },
    { signal },
  );
  canvas.addEventListener(
    'pointercancel',
    () => {
      drag = null;
      hud.$('#drag-box').hidden = true;
    },
    { signal },
  );
  canvas.addEventListener(
    'dblclick',
    (e) => {
      const p = field.worldAt(e.clientX, e.clientY);
      if (!p) return;
      const unit = state.units.find((u) => u.side === 'player' && distance(u, p) < 4);
      if (unit)
        selected = new Set(
          state.units.filter((u) => u.side === 'player' && u.kind === unit.kind).map((u) => u.id),
        );
    },
    { signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (
        (e.target as HTMLElement).matches('button') &&
        (e.key === ' ' || e.key === 'Enter' || e.key === 'Tab')
      )
        return;
      if ((e.target as HTMLElement).matches('input,textarea,select') || !started || state.winner)
        return;
      const key = e.key.toLowerCase();
      if (!hud.$('#atlas').hidden) {
        if (key === 'escape') hud.$('#atlas').hidden = true;
        return;
      }
      keys.add(key);
      if (key.startsWith('arrow') || key === ' ' || key === 'tab') e.preventDefault();
      if (e.repeat) return;
      if (key === ' ') {
        paused = !paused;
        accumulator = 0;
      } else if (key === 'escape') {
        setMode('');
        hud.$('#help-screen').hidden = true;
      } else if (key === 'tab')
        selected = new Set(state.units.filter((u) => u.side === 'player').map((u) => u.id));
      else if (key === 'c') selectCommander();
      else if (key === 'h') field.focus({ x: -31, z: 0 });
      else if (key === 'a') setMode('attack');
      else if (key === 'r') setMode('rally');
      else if (key === 'f') {
        const hero = state.units.find((u) => u.side === 'player' && u.kind === 'commander');
        if (hero) send({ type: 'ability', id: hero.id });
      } else if (key === 'q' || key === 'w' || key === 'e')
        send({ type: 'recruit', kind: key === 'q' ? 'warden' : key === 'w' ? 'kiln' : 'moth' });
      else if (/^[1-4]$/.test(key)) {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          groups.set(key, [...selected]);
          hud.toast(`Group ${key} saved.`);
        } else
          selected = new Set(
            (groups.get(key) ?? []).filter((id) =>
              state.units.some((u) => u.id === id && u.side === 'player'),
            ),
          );
      }
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()), { signal });
  window.addEventListener('blur', () => keys.clear(), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && started) {
        paused = true;
        accumulator = 0;
        keys.clear();
      }
    },
    { signal },
  );
  cleanupInput = () => abort.abort();
}
function animate(now: number) {
  const dt = Math.min(0.15, (now - lastTime) / 1000);
  lastTime = now;
  if (started && !paused && !state.winner) {
    if (
      !state.options.practice &&
      state.tick >= nextCouncil &&
      !state.pact &&
      !pending &&
      state.tick >= state.ai.focusUntil
    ) {
      nextCouncil = state.tick + 300;
      void consult('');
    }
    accumulator += dt;
    while (accumulator >= DT) {
      field.beforeTick(state);
      step(state);
      accumulator -= DT;
    }
  }
  for (const id of selected)
    if (!state.units.some((u) => u.id === id && u.side === 'player')) selected.delete(id);
  if (started) {
    const speed = (25 * dt) / field.zoom;
    field.panBy(
      (keys.has('arrowright') ? speed : 0) - (keys.has('arrowleft') ? speed : 0),
      (keys.has('arrowdown') ? speed : 0) - (keys.has('arrowup') ? speed : 0),
    );
  }
  field.update(
    state,
    selected,
    dt,
    paused || !!state.winner,
    paused || state.winner ? 1 : accumulator / DT,
  );
  if (now - uiTime > 100) {
    archive.save(state);
    hud.update(state, selected, paused, field.pan, field.zoom);
    uiTime = now;
  }
  if (!state.options.practice && state.winner && !saved) {
    saved = true;
    try {
      localStorage.setItem(
        'ashen-crown.last-battle',
        JSON.stringify({
          winner: state.winner,
          trust: state.trust,
          grievance: state.grievance,
          seed: state.seed,
        }),
      );
    } catch {
      /* Storage is optional. */
    }
  }
  requestAnimationFrame(animate);
}
void openRoyalArchive().then((db) => {
  archive = db;
  setup();
  window.addEventListener('pagehide', () => archive.save(state));
  requestAnimationFrame(animate);
});
