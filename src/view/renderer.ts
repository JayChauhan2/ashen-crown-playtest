import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { clamp, elevation, STATS } from '../sim/data';
import type { GameEvent, Pos, State } from '../sim/types';
import { createArmy } from './army';
import { AudioDirector } from './audio';
import { atmosphere } from './atmosphere';
import { COLORS, makeSite, makeWorld, material } from './world';

type Fx = {
  mesh: T.Mesh;
  start: number;
  life: number;
  type: string;
  from: T.Vector3;
  to?: T.Vector3;
};
export class Battlefield {
  readonly scene = new T.Scene();
  readonly camera = new T.OrthographicCamera(-50, 50, 33, -33, 0.1, 250);
  readonly renderer: T.WebGLRenderer;
  readonly softwareRendering: boolean;
  readonly audio = new AudioDirector();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private world: ReturnType<typeof makeWorld>;
  private army: ReturnType<typeof createArmy>;
  private atmosphere: ReturnType<typeof atmosphere>;
  private sites = new Map<string, T.Group>();
  private labels = new Map<string, HTMLDivElement>();
  private bars = new Map<string, HTMLDivElement>();
  private rings = new Map<string, T.Mesh>();
  private caches = new Map<number, T.Group>();
  private effects: Fx[] = [];
  private eventIndex = 0;
  private ray = new T.Raycaster();
  private plane = new T.Plane(new T.Vector3(0, 1, 0), -0.65);
  private projected = new T.Vector3();
  private observer: ResizeObserver;
  private overlay: HTMLDivElement;
  private time = 0;
  private dust: T.Points;
  private intention: T.Mesh;
  private pathLine: T.Line;
  private signature = '';
  pan = { x: -23, z: 3 };
  zoom = 1.72;
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(
    readonly host: HTMLElement,
    state: State,
    readonly inspect: (id: string) => void,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const gpu = gl.getExtension('WEBGL_debug_renderer_info');
    this.softwareRendering =
      !!gpu &&
      /swiftshader|llvmpipe|software rasterizer/i.test(
        gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),
      );
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    host.append(this.renderer.domElement);
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Battlefield. Left click selects, right click moves.',
    );
    this.renderer.domElement.tabIndex = 0;
    this.overlay = document.createElement('div');
    this.overlay.className = 'world-labels';
    host.append(this.overlay);
    this.scene.background = new T.Color(0xc6dce3);
    this.scene.fog = new T.FogExp2(0xc6dce3, 0.0018);
    this.scene.add(new T.HemisphereLight(0xe4f0ff, 0x879277, 1.18));
    const sun = new T.DirectionalLight(0xffe9bd, 2.85);
    sun.position.set(-32, 46, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -65,
      right: 65,
      top: 50,
      bottom: -50,
      near: 1,
      far: 150,
    });
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.12;
    this.scene.add(sun);
    const rim = new T.DirectionalLight(0xb0d5ee, 0.64);
    rim.position.set(20, 15, 30);
    this.scene.add(rim);
    this.world = makeWorld(this.scene, state.seed, state.sites);
    this.army = createArmy(this.scene);
    this.atmosphere = atmosphere(this.scene, state.sites);
    for (const site of state.sites) {
      const model = makeSite(site);
      this.scene.add(model);
      this.sites.set(site.id, model);
      const label = document.createElement('div');
      label.className = 'site-label';
      const mark = {
        seat: 'crown',
        keep: 'home',
        mine: 'gold',
        mill: 'timber',
        quarry: 'stone',
        forge: 'kiln',
      }[site.kind];
      label.innerHTML = `<span class="site-symbol"><img class="site-art" src="/companies/${mark}.png" alt=""/></span><b>${site.name}</b><i><em></em></i>`;
      this.addInspection(label, site);
      this.overlay.append(label);
      this.labels.set(site.id, label);
      if (site.kind === 'forge' || site.kind === 'keep') {
        const fire = new T.PointLight(
          site.kind === 'forge' ? 0xff702a : COLORS[site.owner],
          18,
          9,
          2,
        );
        fire.position.set(site.x, 2.3, site.z + 2);
        this.scene.add(fire);
      }
    }
    this.intention = new T.Mesh(
      new T.RingGeometry(5.7, 5.78, 64),
      new T.MeshBasicMaterial({
        color: COLORS.enemy,
        transparent: true,
        opacity: 0.4,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    this.intention.rotation.x = -Math.PI / 2;
    this.scene.add(this.intention);
    const positions = new Float32Array(250 * 3);
    // Visual-only seeded placement; decisions never depend on these particles.
    for (let i = 0; i < 250; i++) {
      positions[i * 3] = Math.sin(i * 94.2) * 48;
      positions[i * 3 + 1] = 1 + (i % 11) * 0.6;
      positions[i * 3 + 2] = Math.cos(i * 37.8) * 34;
    }
    this.dust = new T.Points(
      new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(positions, 3)),
      new T.PointsMaterial({
        color: 0xffdc9a,
        size: 0.12,
        transparent: true,
        opacity: 0.55,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.dust);
    this.pathLine = new T.Line(
      new T.BufferGeometry(),
      new T.LineDashedMaterial({
        color: COLORS.gold,
        dashSize: 0.6,
        gapSize: 0.4,
        transparent: true,
        opacity: 0.65,
      }),
    );
    this.scene.add(this.pathLine);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new T.Vector2(1280, 720), 0.17, 0.4, 1.2);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.left = (-33 * w) / h;
    this.camera.right = (33 * w) / h;
    this.camera.updateProjectionMatrix();
  }
  focus(pos: Pos) {
    this.pan.x = clamp(pos.x, -34, 34);
    this.pan.z = clamp(pos.z, -24, 24);
  }
  panBy(dx: number, dz: number) {
    this.focus({ x: this.pan.x + dx, z: this.pan.z + dz });
  }
  zoomBy(amount: number) {
    this.zoom = clamp(this.zoom + amount, 0.7, 4.5);
  }
  worldAt(clientX: number, clientY: number): Pos | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new T.Vector2(
        ((clientX - r.left) / r.width) * 2 - 1,
        (-(clientY - r.top) / r.height) * 2 + 1,
      ),
      this.camera,
    );
    this.plane.constant = -0.65;
    const hit = this.ray.ray.intersectPlane(this.plane, new T.Vector3());
    if (hit) {
      for (let pass = 0; pass < 3; pass++) {
        this.plane.constant = -elevation(hit.x, hit.z);
        this.ray.ray.intersectPlane(this.plane, hit);
      }
    }
    return hit ? { x: clamp(hit.x, -47, 47), z: clamp(hit.z, -32, 32) } : null;
  }
  screen(pos: Pos, height = 1) {
    this.projected.set(pos.x, elevation(pos.x, pos.z) + height, pos.z).project(this.camera);
    return {
      x: ((this.projected.x + 1) / 2) * this.host.clientWidth,
      y: ((1 - this.projected.y) / 2) * this.host.clientHeight,
      visible: Math.abs(this.projected.x) < 1.1 && Math.abs(this.projected.y) < 1.1,
    };
  }
  private addInspection(label: HTMLElement, site: State['sites'][number]) {
    const button = document.createElement('button');
    button.className = 'inspect-pin';
    button.textContent = 'i';
    button.setAttribute('aria-label', 'About ' + site.name);
    button.onclick = (e) => {
      e.stopPropagation();
      this.inspect(site.id);
    };
    label.append(button);
  }
  private labelAt(el: HTMLElement, pos: Pos, height: number) {
    const p = this.screen(pos, height);
    el.hidden = !p.visible;
    el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
  }
  private pulse(pos: Pos, color: number, size = 4, life = 1, type = 'pulse') {
    const mesh = new T.Mesh(
      new T.RingGeometry(0.9, 1, 48),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, elevation(pos.x, pos.z) + 0.16, pos.z);
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    this.effects.push({
      mesh,
      start: this.time,
      life,
      type,
      from: new T.Vector3(size, size, size),
    });
  }
  private event(e: GameEvent, s: State) {
    if (e.side !== 'enemy' || e.type === 'hit' || e.type === 'arrow' || e.type === 'speech')
      this.audio.cue(e.type);
    if (!e.pos) return;
    const color = e.side ? COLORS[e.side] : COLORS.gold;
    if (e.type === 'capture' || e.type === 'heal' || e.type === 'cache-claimed')
      this.pulse(e.pos, e.type === 'heal' ? 0x9ae4b3 : color, e.type === 'heal' ? 10 : 5, 1.4);
    if (e.type === 'order' && e.side === 'player') this.pulse(e.pos, COLORS.gold, 1.7, 0.65);
    if (e.type === 'death') this.pulse(e.pos, color, 1.2, 0.7);
    if (e.type === 'hit') {
      const victim =
        s.units.find((u) => u.id === e.target) ?? s.sites.find((t) => t.id === e.target);
      if (victim) this.pulse(victim, 0xffd09c, 0.45, 0.2);
    }
    if (e.type === 'arrow') {
      const target =
        s.units.find((u) => u.id === e.target) ?? s.sites.find((t) => t.id === e.target);
      if (!target) return;
      const mesh = new T.Mesh(
        new T.IcosahedronGeometry(0.26, 1),
        new T.MeshBasicMaterial({ color: 0xff852a }),
      );
      this.scene.add(mesh);
      this.effects.push({
        mesh,
        start: this.time,
        life: 0.4,
        type: 'arrow',
        from: new T.Vector3(e.pos.x, elevation(e.pos.x, e.pos.z) + 1.3, e.pos.z),
        to: new T.Vector3(target.x, elevation(target.x, target.z) + 1.1, target.z),
      });
    }
  }
  beforeTick(s: State) {
    this.army.beforeTick(s);
  }
  update(s: State, selection: Set<string>, dt: number, paused: boolean, alpha: number) {
    if (!paused) this.time += dt;
    this.camera.zoom = this.zoom;
    this.camera.position.set(this.pan.x + 19, 50, this.pan.z + 50);
    this.camera.lookAt(this.pan.x, 0, this.pan.z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const time = this.reduced ? 0 : this.time;
    this.world.update(time);
    this.army.update(s, time, dt, paused, alpha);
    this.atmosphere.update(time, (this.host.clientHeight * this.zoom) / 66);
    this.dust.rotation.y = time * 0.004;
    this.audio.tension(s.frames.at(-1)?.tension ?? 0.1);
    if (this.eventIndex > s.events.length) this.eventIndex = 0;
    for (; this.eventIndex < s.events.length; this.eventIndex++)
      if (s.events[this.eventIndex].tick >= s.tick - 10) this.event(s.events[this.eventIndex], s);
    for (const site of s.sites) {
      if (!this.sites.has(site.id)) {
        const model = makeSite(site);
        this.scene.add(model);
        this.sites.set(site.id, model);
        const label = document.createElement('div');
        label.className = 'site-label';
        label.innerHTML = '<b>Field camp</b><i><em></em></i>';
        this.addInspection(label, site);
        this.overlay.append(label);
        this.labels.set(site.id, label);
      }
      const g = this.sites.get(site.id)!;
      if (site.charter && !g.getObjectByName('charter')) {
        const hall = new T.Mesh(
          new T.BoxGeometry(2.1, 1.8, 1.5),
          material(site.charter === 'market' ? 0xc68c48 : 0x514c47),
        );
        hall.name = 'charter';
        hall.position.set(3.6, 0.9, 1.4);
        hall.castShadow = true;
        g.add(hall);
        const roof = new T.Mesh(
          site.charter === 'market'
            ? new T.ConeGeometry(1.6, 1.1, 4)
            : new T.CylinderGeometry(0.3, 0.43, 2.7, 8),
          material(site.charter === 'market' ? 0xa24131 : 0x775244),
        );
        roof.position.set(0.4, 1.35, 0);
        hall.add(roof);
      }
      g.userData.team.color.setHex(COLORS[site.owner]);
      g.userData.glow.color.setHex(COLORS[site.owner]);
      g.userData.glow.emissive.setHex(COLORS[site.owner]);
      g.userData.ring.material.color.setHex(COLORS[site.owner]);
      const crystal = g.getObjectByName('crystal');
      if (crystal) {
        crystal.rotation.y = time * 0.6;
        crystal.position.y = 2.4 + Math.sin(time * 1.3) * 0.15;
      }
      const beam = g.getObjectByName('beam') as T.Mesh | undefined;
      if (beam) (beam.material as T.MeshBasicMaterial).color.setHex(COLORS[site.owner]);
      g.userData.banner.rotation.y = Math.sin(time * 2 + site.x) * 0.18;
      const cloth = g.userData.banner.geometry.attributes.position as T.BufferAttribute;
      for (let v = 0; v < cloth.count; v++)
        cloth.setZ(
          v,
          Math.sin(time * 3 + cloth.getX(v) * 6 + site.x) * 0.13 * (cloth.getX(v) + 0.4),
        );
      cloth.needsUpdate = true;
      g.userData.banner.material.color.setHex(COLORS[site.owner]);
      const label = this.labels.get(site.id)!;
      label.dataset.owner = site.owner;
      label.classList.toggle('capturing', site.capture > 0);
      (label.querySelector('em') as HTMLElement).style.width =
        `${site.kind === 'keep' ? (site.hp / site.maxHp) * 100 : (site.capture / 8) * 100}%`;
      this.labelAt(label, site, site.kind === 'keep' ? 9.6 : site.kind === 'seat' ? 7.2 : 4);
      label.classList.toggle(
        'minor-site',
        site.kind !== 'keep' && site.kind !== 'seat' && !site.capture && this.zoom < 2.45,
      );
    }
    for (const [id, bar] of this.bars)
      if (!s.units.some((u) => u.id === id)) {
        bar.remove();
        this.bars.delete(id);
        const r = this.rings.get(id);
        if (r) {
          this.scene.remove(r);
          r.geometry.dispose();
          (r.material as T.Material).dispose();
          this.rings.delete(id);
        }
      }
    for (const u of s.units) {
      let bar = this.bars.get(u.id);
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'unit-bar';
        bar.innerHTML = '<i></i>';
        this.overlay.append(bar);
        this.bars.set(u.id, bar);
      }
      const visible = selection.has(u.id) || u.hp < u.maxHp * 0.98;
      const pose = this.army.positions.get(u.id) ?? u;
      this.labelAt(bar, pose, 2.6);
      bar.hidden ||= !visible;
      bar.dataset.side = u.side;
      (bar.firstElementChild as HTMLElement).style.width = `${(u.hp / u.maxHp) * 100}%`;
      let ring = this.rings.get(u.id);
      if (!ring) {
        ring = new T.Mesh(
          new T.RingGeometry(1.7, 1.82, 48),
          new T.MeshBasicMaterial({
            color: COLORS.gold,
            transparent: true,
            opacity: 0.85,
            side: T.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        this.scene.add(ring);
        this.rings.set(u.id, ring);
      }
      ring.visible = selection.has(u.id);
      ring.position.set(pose.x, elevation(pose.x, pose.z) + 0.14, pose.z);
    }
    const target = s.sites.find((t) => t.id === s.ai.target);
    this.intention.visible = !!target && s.tick > 100 && !s.winner;
    if (target) {
      this.intention.position.set(target.x, elevation(target.x, target.z) + 0.1, target.z);
      this.intention.scale.setScalar(1 + Math.sin(time * 1.5) * 0.04);
    }
    for (const cache of s.director.events) {
      let g = this.caches.get(cache.id);
      if (!g) {
        g = new T.Group();
        g.position.set(cache.pos.x, elevation(cache.pos.x, cache.pos.z), cache.pos.z);
        const chest = new T.Mesh(new T.BoxGeometry(1.8, 1.1, 1.2), material(0xa47b35, 0.5, 0.5));
        chest.position.y = 0.6;
        g.add(chest);
        const band = new T.Mesh(
          new T.BoxGeometry(0.25, 1.15, 1.25),
          material(COLORS.gold, 0.3, 0.8),
        );
        band.position.y = 0.6;
        g.add(band);
        const halo = new T.Mesh(
          new T.RingGeometry(3.5, 3.65, 48),
          new T.MeshBasicMaterial({
            color: COLORS.gold,
            side: T.DoubleSide,
            transparent: true,
            opacity: 0.7,
          }),
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.1;
        g.add(halo);
        const label = document.createElement('div');
        label.className = 'cache-label';
        this.overlay.append(label);
        g.userData.label = label;
        this.scene.add(g);
        this.caches.set(cache.id, g);
      }
      g.visible = cache.status === 'warning' || cache.status === 'active';
      g.children[0].visible = g.children[1].visible = cache.status === 'active';
      const label = g.userData.label as HTMLElement;
      this.labelAt(label, cache.pos, 2.4);
      label.hidden ||= !g.visible;
      label.textContent =
        cache.status === 'warning'
          ? `SUPPLIES · ${Math.ceil((cache.arrives - s.tick) / 10)}s`
          : '◆ 90 GOLD';
    }
    const sig = [...selection].join(',') + ':' + s.journal.length + ':' + Math.floor(s.tick / 5);
    if (sig !== this.signature) {
      this.signature = sig;
      const unit = s.units.find((u) => selection.has(u.id));
      const points =
        unit && unit.path.length
          ? [unit, ...unit.path].map((p) => new T.Vector3(p.x, elevation(p.x, p.z) + 0.2, p.z))
          : [];
      this.pathLine.geometry.dispose();
      this.pathLine.geometry = new T.BufferGeometry().setFromPoints(points);
      this.pathLine.computeLineDistances();
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i],
        t = (this.time - e.start) / e.life;
      if (t >= 1) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        (e.mesh.material as T.Material).dispose();
        this.effects.splice(i, 1);
        continue;
      }
      if (e.type === 'arrow' && e.to) {
        e.mesh.position.lerpVectors(e.from, e.to, t);
        e.mesh.position.y += Math.sin(t * Math.PI) * 2;
        e.mesh.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          e.to.clone().sub(e.from).normalize(),
        );
      } else {
        e.mesh.scale.copy(e.from).multiplyScalar(0.3 + t * 0.9);
        (e.mesh.material as T.MeshBasicMaterial).opacity = (1 - t) * 0.8;
      }
    }
    this.renderer.info.reset();
    if (this.bloom.enabled) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
  quality(high: boolean) {
    this.world.quality(high);
    this.bloom.enabled = high;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, high ? 1.5 : this.softwareRendering ? 0.85 : 1),
    );
    this.renderer.shadowMap.enabled = high;
    this.resize();
  }
  dispose() {
    this.observer.disconnect();
    this.audio.dispose();
    this.army.dispose();
    this.composer.dispose();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
        o.geometry.dispose();
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        materials.forEach((m) => {
          const map = (m as T.MeshStandardMaterial).map;
          map?.dispose();
          m.dispose();
        });
      }
    });
    this.renderer.dispose();
    this.host.replaceChildren();
  }
}
