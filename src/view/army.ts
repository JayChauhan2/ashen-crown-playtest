import * as T from 'three';
import { elevation, STATS } from '../sim/data';
import type { State, Pos } from '../sim/types';
import { company } from './companies';
import { COLORS } from './world';

export function createArmy(scene: T.Scene) {
  // Batch every rigid part by geometry and material, across both armies.
  const batches = new Map<string, T.InstancedMesh>();
  const actors = new Map<
    string,
    {
      side: string;
      forms: ReturnType<typeof company>[];
      pose: Pos & { angle: number };
      phase: number;
    }
  >();
  const previous = new Map<string, Pos & { facing: number; cooldown: number }>();
  const positions = new Map<string, Pos>();
  return {
    positions,
    beforeTick(s: State) {
      previous.clear();
      for (const u of s.units)
        previous.set(u.id, { x: u.x, z: u.z, facing: u.facing, cooldown: u.cooldown });
    },
    update(state: State, time: number, dt: number, paused: boolean, alpha: number) {
      for (const mesh of batches.values()) mesh.count = 0;
      const alive = new Set(state.units.map((u) => u.id));
      for (const id of actors.keys())
        if (!alive.has(id)) {
          actors.delete(id);
          positions.delete(id);
        }
      for (const u of state.units) {
        let a = actors.get(u.id);
        if (!a || a.side !== u.side) {
          a = {
            side: u.side,
            forms: Array.from({ length: STATS[u.kind].members }, () =>
              company(u.kind, COLORS[u.side]),
            ),
            pose: { x: u.x, z: u.z, angle: u.facing },
            phase: Number(u.id.slice(1)) * 0.76,
          };
          actors.set(u.id, a);
          positions.set(u.id, a.pose);
        }
        const p = a.pose,
          last = previous.get(u.id) ?? u;
        const oldX = p.x,
          oldZ = p.z;
        p.x = last.x + (u.x - last.x) * alpha;
        p.z = last.z + (u.z - last.z) * alpha;
        const travel = Math.hypot(p.x - oldX, p.z - oldZ);
        const turn = Math.atan2(Math.sin(u.facing - p.angle), Math.cos(u.facing - p.angle));
        p.angle += turn * (1 - Math.exp(-dt * 11));
        const cooldown =
          u.cooldown > last.cooldown
            ? u.cooldown
            : last.cooldown + (u.cooldown - last.cooldown) * alpha;
        const cos = Math.cos(p.angle),
          sin = Math.sin(p.angle);
        const count = Math.ceil((u.hp / u.maxHp) * a.forms.length);
        if (!paused) a.phase += travel * 3.6;
        for (let i = 0; i < count; i++) {
          const { root, torso, arms, limbs } = a.forms[i];
          const ox = a.forms.length === 1 ? 0 : (i - (a.forms.length - 1) / 2) * 1.38,
            oz = i % 2 ? -0.36 : 0.18;
          const x = p.x + ox * cos + oz * sin,
            z = p.z - ox * sin + oz * cos;
          root.position.set(x, elevation(x, z), z);
          root.rotation.y = p.angle;
          const beat = a.phase + i * 1.7,
            stride = Math.sin(beat) * Math.min(1, (travel / Math.max(0.001, dt)) * 0.35);
          const swing = u.attackTarget
            ? Math.max(0, 1 - Math.abs(STATS[u.kind].cooldown - cooldown - 0.14) * 3.8)
            : 0;
          torso.position.y =
            u.kind === 'moth' ? 1.55 + Math.sin(time * 3 + i) * 0.16 : Math.abs(stride) * 0.12;
          if (u.kind === 'moth') {
            arms[0].rotation.z = -0.24 - Math.sin(time * 8 + i) * 0.55;
            arms[1].rotation.z = -arms[0].rotation.z;
          } else if (u.kind === 'kiln') {
            for (const wheel of limbs) wheel.rotation.x = beat;
            arms[0].rotation.x = -swing * 0.43;
          } else {
            for (let j = 0; j < 2; j++) {
              limbs[j].rotation.x = stride * (j ? -1 : 1) * 0.88;
              arms[j].rotation.x =
                (j ? 1 : -1) * stride * 0.44 -
                (j === Math.floor(state.tick / 12) % 2 ? swing * 1.65 : 0);
            }
            torso.rotation.y = swing * 0.24;
          }
          root.updateMatrixWorld();
          root.traverse((obj) => {
            if (!(obj instanceof T.Mesh)) return;
            const key = obj.geometry.uuid + obj.material.uuid;
            let mesh = batches.get(key);
            if (!mesh) {
              mesh = new T.InstancedMesh(obj.geometry, obj.material, 1024);
              mesh.count = 0;
              mesh.castShadow = true;
              mesh.frustumCulled = false;
              mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
              batches.set(key, mesh);
              scene.add(mesh);
            }
            mesh.setMatrixAt(mesh.count++, obj.matrixWorld);
          });
        }
      }
      for (const mesh of batches.values()) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of batches.values()) {
        scene.remove(mesh);
        mesh.dispose();
      }
      actors.clear();
      positions.clear();
    },
  };
}
