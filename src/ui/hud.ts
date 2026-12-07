import { portraitGallery } from './audience';
import { rulers, courtStatus, describeCourt, type Audience, type Region } from '../sim/courts';
import { describe } from '../sim/treaties';
import { atlasMarkup, atlasDetail } from './atlas';
import { capitals, district } from '../sim/kingdoms';
import { ARMY_CAP, SCORE_TO_WIN, STATS, MATERIAL_COST } from '../sim/data';

import type { Command, Kind, Pos, State } from '../sim/types';

export const icon = (kind: Kind) =>
  `<img class="company-icon" src="/companies/${kind}.png" alt="" />`;
const token = (name: string) => `<img class="hud-token" src="/companies/${name}.png" alt="" />`;
const price = (kind: Kind) =>
  [
    STATS[kind].cost + ' gold',
    MATERIAL_COST[kind].timber ? MATERIAL_COST[kind].timber + ' timber' : '',
    MATERIAL_COST[kind].stone ? MATERIAL_COST[kind].stone + ' stone' : '',
  ]
    .filter(Boolean)
    .join(' · ');
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export type Actions = {
  send: (c: Command) => void;
  mode: (m: 'move' | 'attack' | 'rally') => void;
  start: () => void;
  practice: () => void;
  pause: () => void;
  help: () => void;
  restart: () => void;
  focus: (p: Pos) => void;
  selectAll: () => void;
  selectCommander: () => void;
  sound: () => boolean;
  quality: () => boolean;
  export: () => void;
};
export class HUD {
  readonly root: HTMLDivElement;
  private portraits: ReturnType<typeof portraitGallery>;
  private minimap: HTMLCanvasElement;
  private log: HTMLElement;
  private selection: HTMLElement;
  private region = 'glasscourt';
  private inspected?: string;
  audience: Audience = 'veyra';
  private renderedAudience?: Audience;
  private unsent = new Map<Audience, string>();
  private lastEvent = 0;
  private selectionKey = '';
  private lastToast = 0;
  private ready = false;
  constructor(
    host: HTMLElement,
    readonly actions: Actions,
    sites: State['sites'],
  ) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    host.append(this.root);
    this.root.innerHTML = `
      <section class="scoreboard" aria-label="Kingdoms"><button id="atlas-open">Kingdom atlas ↗</button><div id="seals">${capitals.map((c) => `<i data-seal="${c.id}" title="${c.name}"></i>`).join('')}</div><p id="objective"></p></section>${atlasMarkup(sites)}
      <div class="top-right"><div class="purse"><div>${token('gold')}<b id="gold"></b><small>Gold</small></div><div>${token('timber')}<b id="timber"></b><small>Timber</small></div><div>${token('stone')}<b id="stone"></b><small>Stone</small></div></div><div class="top-tools"><button id="sound" title="Toggle sound" aria-label="Toggle sound">${token('sound')}</button><button id="quality" title="Toggle visual quality" aria-label="Toggle visual quality">${token('quality')}</button><button id="help" title="Controls" aria-label="Show controls">${token('help')}</button><button id="pause" title="Pause (Space)" aria-label="Pause battle">${token('pause')}</button></div><time id="clock">0:00</time></div>
      <aside id="site-info" hidden><button id="site-close" aria-label="Close place information">×</button><b id="site-name"></b><p id="site-purpose"></p></aside><div id="notice" class="notice" role="status" hidden></div>
      <div id="coach" class="coach" hidden>Right-click a capital to claim its kingdom.<button aria-label="Dismiss hint">×</button></div>
      <div id="pact" class="pact" hidden></div>
      <section class="map-panel"><div class="panel-heading"><span>THE REALM</span><button id="home" title="Focus your keep (H)">${token('home')}</button></div><canvas id="minimap" width="376" height="244" aria-label="Minimap. Click to move the camera."></canvas><div class="map-foot"><span id="army-count">4 / 18 squads</span><button id="all" title="Select army (Tab)">ARMY ↗</button></div></section>
      <section class="command-panel"><div id="selection" class="selection"><span class="selection-empty">Select a squad to give orders</span><button id="select-commander">COMMANDER <kbd>C</kbd></button></div><div class="recruit-heading"><span>REINFORCEMENTS</span><small id="queue-status">From Dawn Keep</small></div><div class="recruits">${(['warden', 'kiln', 'moth'] as Kind[]).map((kind, i) => `<button data-recruit="${kind}" title="${STATS[kind].description} ${price(kind)}">${icon(kind)}<span>${STATS[kind].name}<em class="unit-role">${{ warden: 'Siege & field camps', kiln: 'Ranged area damage', moth: 'Fast capture', commander: 'Heals nearby allies' }[kind]}</em><small>${price(kind)} <kbd>${['Q', 'W', 'E'][i]}</kbd></small></span></button>`).join('')}</div><div id="queue" class="queue"></div></section>
      <section class="chat-panel collapsed"><button class="chat-heading" id="chat-toggle" aria-expanded="false"><span class="queen-avatar"><img id="royal-face" src="/rulers/veyra.webp" alt=""/></span><span><b id="ruler-name">QUEEN VEYRA</b><small id="queen-mood">Watchful · local rival</small></span><em>−</em></button><div class="chat-body"><label class="address">Write to <select id="audience"><option value="all">All rulers · public council</option>${Object.entries(
        rulers,
      )
        .map(
          ([id, r]) =>
            `<option value="${id}" ${id === 'veyra' ? 'selected' : ''}>${r.name} · ${r.realm}</option>`,
        )
        .join(
          '',
        )}</select></label><button id="meet-ruler" title="View the ruler in 3D">View ruler ↗</button><div id="courier" role="status" hidden>A pigeon carries your letter…</div><div id="chat-log" class="chat-log" aria-live="polite" aria-label="Conversation"></div><div id="proposal" class="proposal" hidden></div><details id="sealed" hidden><summary>Signed terms</summary><div id="signed-terms"></div></details><form id="chat-form"><label class="sr-only" for="message">Message the queen</label><input id="message" maxlength="800" placeholder="Write to Veyra · Enter to send" autocomplete="off"/></form></div></section>
      <div id="mode-hint" class="mode-hint" hidden></div>
      <div id="drag-box" class="drag-box" hidden></div>
      <div id="pause-screen" class="pause-screen" hidden><div><span class="eyebrow">THE BATTLE WAITS</span><h2>Take a breath.</h2><button id="resume" class="primary">RESUME BATTLE</button><button id="save-replay">SAVE REPLAY</button><button id="restart-pause">NEW BATTLE</button></div></div>
      <div id="help-screen" class="modal" hidden><div><span class="eyebrow">COMMAND THE FIELD</span><h2>A few good orders.</h2><dl><dt>Select soldiers</dt><dd>Click or drag a box. Shift adds squads.</dd><dt>Move / attack</dt><dd>Right-click ground / enemies. A then click attacks along a route.</dd><dt>Queue a route</dt><dd>Shift + right-click.</dd><dt>Camera</dt><dd>Arrow keys or middle-drag. Scroll to zoom. H returns home.</dd><dt>Recruit</dt><dd>Q Stonebinders · W Kiln crews · E Lantern moths</dd><dt>Commander</dt><dd>C selects. F heals nearby allies.</dd><dt>Control groups</dt><dd>Ctrl + 1–4 saves. 1–4 selects.</dd><dt>Pause</dt><dd>Space. You can plan and give orders while paused.</dd></dl><p>On touch screens, tap a squad, then tap a destination.</p><button id="close-help" class="primary">BACK TO THE FIELD</button></div></div>
      <div id="ending" class="modal ending" hidden></div>
      <div id="title-screen" class="title-screen"><div class="title-copy"><span class="eyebrow">THE FIVE KINGDOMS</span><h1>ASHEN<br/><em>CROWN</em></h1><div class="title-rule"></div><p class="title-description">Take three kingdoms and hold them for 45 seconds,<br/>or bring down the rival keep.</p><button id="learn" class="primary">Learn to play <span>↗</span></button><small class="practice-note">Practice while Veyra holds fire.</small><button id="begin" class="direct-battle">ENTER THE REALM <span>↗</span></button></div></div>
    `;
    this.portraits = portraitGallery(this.root);
    this.$('#meet-ruler').onclick = () => {
      if (this.audience !== 'all') void this.portraits.open(this.audience);
    };
    this.minimap = this.$('#minimap');
    this.log = this.$('#chat-log');
    this.selection = this.$('#selection');
    const on = (selector: string, fn: () => void) => this.$(selector).addEventListener('click', fn);
    const atlas = this.$('#atlas');
    on('#atlas-open', () => {
      atlas.hidden = !atlas.hidden;
    });
    atlas.querySelectorAll<HTMLButtonElement>('[data-realm]').forEach(
      (b) =>
        (b.onclick = () => {
          const kind = b.dataset.realm;
          actions.send(
            kind === 'envoy'
              ? { type: 'envoy', site: this.region }
              : {
                  type: 'charter',
                  site: this.region,
                  kind: kind === 'market' ? 'market' : 'foundry',
                },
          );
        }),
    );
    on('#site-close', () => {
      this.inspected = undefined;
      this.$('#site-info').hidden = true;
    });
    on('#atlas-close', () => {
      atlas.hidden = true;
    });
    on('#atlas-focus', () => {
      actions.focus(capitals.find((c) => c.id === this.region)!);
      atlas.hidden = true;
    });
    atlas.querySelectorAll<SVGGElement>('[data-capital]').forEach((g) => {
      const select = () => {
        this.region = g.dataset.capital!;
      };
      g.addEventListener('click', select);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      });
    });
    on('#learn', actions.practice);
    on('#begin', () => {
      this.ready = true;
      this.$('#title-screen').hidden = true;
      this.$('#coach').hidden = false;
      actions.start();
    });
    on('#pause', actions.pause);
    on('#resume', actions.pause);
    on('#restart-pause', actions.restart);
    on('#save-replay', actions.export);
    on('#help', () => {
      actions.help();
      this.$('#help-screen').hidden = false;
    });
    on('#close-help', () => {
      this.$('#help-screen').hidden = true;
    });
    on('#sound', () => {
      this.$('#sound').setAttribute('aria-pressed', String(actions.sound()));
    });
    on('#quality', () => {
      this.toast(actions.quality() ? 'Cinematic visuals' : 'Performance visuals');
    });
    on('#home', () => actions.focus({ x: -31, z: 0 }));
    on('#all', actions.selectAll);
    on('#coach button', () => {
      this.$('#coach').hidden = true;
    });
    const address = this.$<HTMLSelectElement>('#audience');
    const changeRecipient = (id: Audience) => {
      const input = this.$<HTMLInputElement>('#message');
      this.unsent.set(this.audience, input.value);
      this.audience = id;
      address.value = id;
      input.value = this.unsent.get(id) ?? '';
      input.placeholder =
        id === 'all' ? 'Write to all six rulers…' : 'Write to ' + rulers[id].name + '…';
      this.$('label[for="message"]').textContent =
        id === 'veyra' ? 'Message the queen' : input.placeholder;
      this.$('#royal-face').setAttribute(
        'src',
        id === 'all' ? '/companies/crown.png' : '/rulers/' + id + '.webp',
      );
      this.$('#ruler-name').textContent = id === 'all' ? 'Council of rulers' : rulers[id].name;
      this.$('#proposal').hidden = true;
      this.$('#meet-ruler').hidden = id === 'all';
    };
    address.addEventListener('change', () => changeRecipient(address.value as Audience));
    on('#atlas-write', () => {
      if (address.disabled) {
        this.toast('Wait for your courier to return.');
        return;
      }
      this.$('#atlas').hidden = true;
      changeRecipient(this.region as Region);
      if (this.$('.chat-panel').classList.contains('collapsed')) this.$('#chat-toggle').click();
      this.$('#message').focus();
    });
    on('#chat-toggle', () => {
      const panel = this.$('.chat-panel');
      panel.classList.toggle('collapsed');
      this.$('#chat-toggle').setAttribute(
        'aria-expanded',
        String(!panel.classList.contains('collapsed')),
      );
    });
    this.root.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      if (!button) return;
      if (button.dataset.recruit)
        actions.send({ type: 'recruit', kind: button.dataset.recruit as Kind });
      if (button.dataset.draft) {
        const input = this.$<HTMLInputElement>('#message');
        input.value = button.dataset.draft;
        input.focus();
      }
      if (
        button.dataset.action === 'move' ||
        button.dataset.action === 'attack' ||
        button.dataset.action === 'rally'
      )
        actions.mode(button.dataset.action);
      if (button.dataset.camp) actions.send({ type: 'camp', id: button.dataset.camp });
      if (button.dataset.heal) actions.send({ type: 'ability', id: button.dataset.heal });
      if (button.dataset.accept)
        actions.send({ type: 'accept', proposal: Number(button.dataset.accept) });
      if (button.dataset.decline) actions.send({ type: 'decline' });
      if (button.id === 'select-commander') actions.selectCommander();
      if (button.id === 'end-again') actions.restart();
      if (button.id === 'end-replay') actions.export();
    });
    this.$('#chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.$<HTMLInputElement>('#message');
      if (!input.readOnly && input.value.trim()) {
        actions.send({ type: 'chat', text: input.value.trim() });
        input.value = '';
      }
    });
    this.minimap.addEventListener('pointerdown', (e) => {
      const r = this.minimap.getBoundingClientRect();
      actions.focus({
        x: ((e.clientX - r.left) / r.width) * 96 - 48,
        z: ((e.clientY - r.top) / r.height) * 66 - 33,
      });
    });
  }
  $<E extends HTMLElement = HTMLElement>(selector: string): E {
    return this.root.querySelector(selector) as E;
  }
  inspect(id: string) {
    this.inspected = this.inspected === id ? undefined : id;
  }
  courier(busy: boolean, message = '') {
    if (busy) {
      const note = document.createElement('p');
      note.className = 'player-message pending-letter';
      note.textContent = message;
      this.log.append(note);
      this.log.scrollTop = this.log.scrollHeight;
    } else this.log.querySelector('.pending-letter')?.remove();
    this.$<HTMLSelectElement>('#audience').disabled = busy;
    this.$('#courier').hidden = !busy;
    this.$<HTMLInputElement>('#message').readOnly = busy;
  }
  toast(text: string) {
    const n = this.$('#notice');
    n.textContent = text;
    n.hidden = false;
    this.lastToast = performance.now();
  }
  setMode(mode: string) {
    const hint = this.$('#mode-hint');
    hint.hidden = !mode;
    hint.textContent =
      mode === 'attack'
        ? 'CLICK TO ATTACK-MOVE · ESC CANCELS'
        : mode === 'rally'
          ? 'CLICK A RALLY POINT · ESC CANCELS'
          : mode
            ? 'CLICK A DESTINATION · ESC CANCELS'
            : '';
  }
  update(s: State, selected: Set<string>, paused: boolean, camera: Pos, zoom: number) {
    const set = (selector: string, text: string) => {
      const el = this.$(selector);
      if (el.textContent !== text) el.textContent = text;
    };
    const site = s.sites.find((t) => t.id === this.inspected);
    this.$('#site-info').hidden = !site;
    if (site) {
      set(
        '#site-name',
        site.name +
          ' · ' +
          (site.owner === 'neutral'
            ? 'Independent'
            : site.owner === 'player'
              ? 'Yours'
              : 'Veyra’s'),
      );
      const effect = site.id.startsWith('camp-')
        ? 'Heals nearby allies outside combat and speeds recruitment.'
        : {
            seat:
              (capitals.find((c) => c.id === site.id)?.benefit ?? '') +
              ' Counts toward the three kingdoms needed to win.',
            mine: 'Earns 2.5 gold per second. Spend gold on recruits, alliances and trade.',
            mill: 'Produces 0.8 timber per second for recruitment and construction.',
            quarry: 'Produces 0.65 stone per second for recruitment and construction.',
            forge: 'Speeds recruitment by 25% and earns 1 gold per second.',
            keep: 'Trains companies, heals nearby allies and fires on enemies. Losing it ends the battle.',
          }[site.kind];
      set('#site-purpose', effect);
    }
    const seats = s.sites.filter((t) => t.kind === 'seat');
    for (const seat of seats) this.$(`[data-seal="${seat.id}"]`).dataset.owner = seat.owner;
    const progress = Math.max(s.score.player, s.score.enemy);
    set(
      '#objective',
      s.options.practice
        ? `${seats.filter((t) => t.owner === 'player').length}/5 kingdoms held`
        : progress > 0
          ? `${s.score.player > 0 ? 'You win' : 'Veyra wins'} in ${Math.ceil(SCORE_TO_WIN - progress)}s`
          : `${seats.filter((t) => t.owner === 'player').length}/3 kingdoms · Hold for 45s`,
    );
    set('#gold', String(Math.floor(s.gold.player)));
    set('#timber', String(Math.floor(s.timber.player)));
    set('#stone', String(Math.floor(s.stone.player)));
    if (!this.$('#atlas').hidden) {
      const capital = seats.find((t) => t.id === this.region)!;
      const canBuild = capital.owner === 'player' && !capital.charter;
      this.$('[data-realm="envoy"]').hidden = capital.owner !== 'neutral';
      this.$('[data-realm="market"]').hidden = !canBuild;
      this.$('[data-realm="foundry"]').hidden = !canBuild;
      set(
        '#charter-cost',
        canBuild ? '25 timber + 15 stone' : capital.charter ? 'Built: ' + capital.charter : '',
      );
      const resources = s.sites.filter(
        (t) => t.kind !== 'seat' && t.kind !== 'keep' && district(t).id === this.region,
      );
      set(
        '#district-detail',
        atlasDetail(s, this.region) +
          ' · ' +
          capitals.find((c) => c.id === this.region)!.benefit +
          ' ' +
          resources.map((t) => t.name).join(', '),
      );
      for (const seat of seats) {
        const g = this.$(`[data-capital="${seat.id}"]`);
        g.dataset.owner = seat.owner;
        g.classList.toggle('chosen', seat.id === this.region);
      }
    }
    set(
      '#clock',
      `${Math.floor(s.tick / 600)}:${String(Math.floor(s.tick / 10) % 60).padStart(2, '0')}`,
    );
    set('#army-count', `${s.units.filter((u) => u.side === 'player').length} / ${ARMY_CAP} squads`);
    set(
      '#queen-mood',
      this.audience === 'all'
        ? 'Public · six rulers'
        : courtStatus(s, this.audience).mood + ' · ' + rulers[this.audience].realm,
    );
    this.$('#pause-screen').hidden = !paused || !this.ready || !!s.winner;
    if (performance.now() - this.lastToast > 4500) this.$('#notice').hidden = true;
    if (s.journal.some((e) => e.command.type === 'order')) this.$('#coach').hidden = true;
    const pact = this.$('#pact');
    pact.hidden = !s.pact && !s.agreements.length;
    this.$('#sealed').hidden = this.audience !== 'veyra' || !s.agreements.length;
    if (s.agreements.length) {
      const terms = s.agreements.flatMap((a) => a.terms);
      const only = terms.length === 1 ? terms[0] : undefined;
      pact.textContent =
        only?.op === 'protect'
          ? (s.sites.find((site) => site.id === only.item)?.name ?? only.item) + ' protected'
          : only?.op === 'peace'
            ? 'Ceasefire signed'
            : 'Treaty in force';
      set('#signed-terms', terms.map((t) => describe(s, t)).join(' • '));
    }
    if (s.pact)
      pact.textContent = `${s.pact.kind === 'truce' ? '⚑ CEASEFIRE' : `⚑ LEAVE ${s.pact.site?.toUpperCase()} ALONE`} · ${Math.ceil((s.pact.until - s.tick) / 10)}s`;
    const units = s.units.filter((u) => selected.has(u.id));
    const heroAlive = s.units.some((u) => u.side === 'player' && u.kind === 'commander');
    const key =
      String(heroAlive) +
      units.map((u) => u.id).join(',') +
      (units.some((u) => u.kind === 'commander')
        ? `:${Math.max(0, Math.ceil((units.find((u) => u.kind === 'commander')!.abilityReady - s.tick) / 10))}`
        : '');
    if (key !== this.selectionKey) {
      this.selectionKey = key;
      const hero = units.find((u) => u.kind === 'commander');
      this.selection.innerHTML = units.length
        ? `<div class="selected-title">${icon(units[0].kind)}<div><b>${units.length === 1 ? STATS[units[0].kind].name : `${units.length} squads selected`}</b><small>${units.length === 1 ? STATS[units[0].kind].description : 'Right-click to move · Shift to queue'}</small></div></div><div class="orders">${units.some((u) => u.kind === 'warden') ? '<button data-camp="' + units.find((u) => u.kind === 'warden')!.id + '">CAMP · 55</button>' : ''}<button data-action="move">MOVE</button><button data-action="attack">ATTACK <kbd>A</kbd></button><button data-action="rally" title="New recruits walk here automatically">RALLY POINT</button>${hero ? `<button data-heal="${hero.id}" ${hero.abilityReady > s.tick ? 'disabled' : ''}>${hero.abilityReady > s.tick ? `${Math.ceil((hero.abilityReady - s.tick) / 10)}s` : 'HEAL'} <kbd>F</kbd></button>` : ''}</div>`
        : '<span class="selection-empty">Select a squad to give orders</span><button id="select-commander">COMMANDER <kbd>C</kbd></button>';
    }
    let recall = this.selection.querySelector<HTMLButtonElement>('[data-recruit="commander"]');
    if (!heroAlive && !recall) {
      recall = document.createElement('button');
      recall.dataset.recruit = 'commander';
      recall.textContent = 'RECALL COMMANDER · ◆ 120';
      this.selection.append(recall);
    }
    if (heroAlive) recall?.remove();
    const keep = s.sites.find((t) => t.id === 'dawn')!;
    const queue = this.$('#queue');
    const queueText = keep.queue.map((k) => STATS[k].name).join(' · ');
    set(
      '#queue-status',
      keep.queue.length
        ? `${Math.ceil(keep.training)}s · ${keep.queue.length} queued`
        : 'From Dawn Keep',
    );
    queue.textContent = queueText;
    queue.hidden = !queueText;
    this.root.querySelectorAll<HTMLButtonElement>('[data-recruit]').forEach((b) => {
      b.disabled =
        s.gold.player < STATS[b.dataset.recruit as Kind].cost ||
        s.timber.player < MATERIAL_COST[b.dataset.recruit as Kind].timber ||
        s.stone.player < MATERIAL_COST[b.dataset.recruit as Kind].stone ||
        keep.queue.length >= 4 ||
        s.units.filter((u) => u.side === 'player').length + keep.queue.length >= ARMY_CAP ||
        !!s.winner ||
        (b.dataset.recruit === 'commander' && keep.queue.includes('commander'));
    });
    const proposal = this.$('#proposal');
    const id = this.audience;
    const p = id === 'veyra' ? s.proposal : null;
    const draft = id === 'veyra' ? s.draft : id === 'all' ? null : s.courts[id].draft;
    proposal.hidden = !p && !draft;
    if (draft && proposal.dataset.id !== String(draft.id)) {
      proposal.dataset.id = String(draft.id);
      proposal.textContent =
        draft.terms
          .map((t) =>
            id === 'veyra' && t.op !== 'join'
              ? describe(s, t)
              : id !== 'all'
                ? describeCourt(t, id)
                : '',
          )
          .join(' • ') + ' · Reply to revise, sign or decline.';
    }
    if (p && proposal.dataset.id !== String(p.id)) {
      proposal.dataset.id = String(p.id);
      proposal.innerHTML =
        p.type === 'cession'
          ? `<b>${s.sites.find((t) => t.id === p.site)?.name} · ${p.cost} gold</b> · Reply yes or no`
          : p.type === 'timber'
            ? `<b>20 timber for ${p.cost} gold</b> · Reply yes or no`
            : `<b>${p.duration}s ceasefire${p.cost ? ` · ◆ ${p.cost}` : ''}</b> · Reply yes or no`;
    }
    const changed = this.renderedAudience !== id;
    if (changed) {
      this.log.replaceChildren();
      this.renderedAudience = id;
    }
    const start = changed ? 0 : this.lastEvent;
    for (let i = start; i < s.events.length; i++) {
      const e = s.events[i];
      if ((e.type === 'speech' || e.type === 'terms') && (e.audience ?? 'veyra') === id) {
        const p = document.createElement('p');
        p.className = e.side === 'player' ? 'player-message' : 'queen-message';
        const by =
          e.type === 'terms'
            ? 'Draft'
            : e.side === 'player'
              ? 'You'
              : rulers[e.speaker ?? 'veyra'].name;
        p.innerHTML = `<b>${escape(by)}</b>${escape(e.text ?? '')}`;
        this.log.append(p);
        while (this.log.children.length > 40) this.log.firstElementChild?.remove();
        this.log.scrollTop = this.log.scrollHeight;
      } else if (
        i >= this.lastEvent &&
        e.text &&
        [
          'capture',
          'cache-warning',
          'cache-ready',
          'cache-claimed',
          'pact',
          'pact-broken',
        ].includes(e.type)
      )
        this.toast(e.text);
    }
    this.lastEvent = s.events.length;
    const ctx = this.minimap.getContext('2d')!,
      w = this.minimap.width,
      h = this.minimap.height;
    const x = (v: number) => ((v + 48) / 96) * w,
      y = (v: number) => ((v + 33) / 66) * h;
    ctx.fillStyle = '#192827';
    ctx.fillRect(0, 0, w, h);
    for (const t of s.sites) {
      ctx.fillStyle =
        t.owner === 'player' ? '#79dce3' : t.owner === 'enemy' ? '#eb7e69' : '#beb395';
      ctx.fillRect(x(t.x) - 5, y(t.z) - 5, 10, 10);
    }
    for (const u of s.units) {
      ctx.fillStyle = u.side === 'player' ? '#9be5e6' : '#f18c76';
      ctx.beginPath();
      ctx.arc(x(u.x), y(u.z), selected.has(u.id) ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#f0ddb188';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      x(camera.x - 27 / zoom),
      y(camera.z - 18 / zoom),
      (w * 54) / 96 / zoom,
      (h * 36) / 66 / zoom,
    );
    if (s.winner && this.$('#ending').hidden) {
      this.$('#ending').hidden = false;
      this.$('#ending').innerHTML =
        `<div class="end-card"><span class="end-crown">${token('crown')}</span><span class="eyebrow">THE FIVE KINGDOMS</span><h2>${s.winner === 'player' ? 'The crown is yours.' : s.winner === 'enemy' ? 'Veyra holds the realm.' : 'An unbroken stalemate.'}</h2><div class="end-stats"><span><b>${Math.floor(s.score.player)} : ${Math.floor(s.score.enemy)}</b>SECONDS OF MAJORITY</span><span><b>${s.kills.player}</b>SQUADS DEFEATED</span><span><b>${s.trust}</b>TRUST</span></div><button id="end-again" class="primary">ANOTHER BATTLE ↗</button><button id="end-replay">SAVE REPLAY</button></div>`;
    }
  }
  dispose() {
    this.portraits.dispose();
    this.root.remove();
  }
}
