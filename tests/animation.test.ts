import { Scene } from 'three';
import { expect, it } from 'vitest';
import { createArmy } from '../src/view/army';
import { createState } from '../src/sim/state';

it('draws intermediate poses between ticks without moving simulation units', () => {
  const state = createState(5),
    army = createArmy(new Scene()),
    unit = state.units[0];
  army.update(state, 0, 0, false, 1);
  const start = unit.x;
  army.beforeTick(state);
  unit.x += 1;
  for (const alpha of [0.25, 0.5, 0.75, 1]) {
    army.update(state, alpha * 0.1, 0.025, false, alpha);
    expect(army.positions.get(unit.id)!.x).toBeCloseTo(start + alpha);
    expect(unit.x).toBe(start + 1);
  }
  army.dispose();
});
