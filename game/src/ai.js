// Teal's skip: a shot-calling AI that reads the house and picks between a
// draw, a guard, a freeze and a takeout by actually simulating each
// candidate on a cloned sheet, then executes with human-scale error.

import { SHEET, STONE_R, PHYS, speedForDistance, speedToPower, powerToSpeed } from './config.js';
import { makeStone, stepPhysics, scoreEnd, distToButton, inHouse, liveStones } from './world.js';

// Angle/power/spin to deliver a stone that finishes near (tx, ty).
// Curl bends the stone sideways late, so the line is aimed off by an amount
// that grows with the throw length; takeout weight is firmer.
export function shotTo(tx, ty, spin, weight = 1, swept = false) {
  const dx = tx - SHEET.centerX;
  const dy = SHEET.hackY - ty;
  const dist = Math.hypot(dx, dy);
  const curlAllowance = spin * Math.min(46, dist * 0.085) * (swept ? 0.55 : 1);
  const angle = Math.atan2(dx - curlAllowance, dy);
  const speed = speedForDistance(dist * weight, swept ? PHYS.sweepFriction : PHYS.friction);
  return { angle, power: Math.max(4, Math.min(100, speedToPower(speed))), spin };
}

// Simulate a delivery on a clone of the sheet; returns the clone state.
export function simulate(state, team, shot, sweep = false) {
  const clone = {
    stones: state.stones.filter((s) => !s.out).map((s) => ({ ...s, moving: false, vx: 0, vy: 0 })),
    brushTrail: [], collisions: [], sweepEnergy: 0, message: '', messageT: 0,
  };
  const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
  const speed = powerToSpeed(shot.power);
  stone.vx = Math.sin(shot.angle) * speed;
  stone.vy = -Math.cos(shot.angle) * speed;
  stone.spin = shot.spin; stone.moving = true; stone.thrown = true;
  clone.stones.push(stone);
  clone.activeStone = stone;
  for (let t = 0; t < 14; t += 1 / 60) {
    stepPhysics(clone, 1 / 60, sweep);
    if (!clone.stones.some((s) => s.moving && !s.out)) break;
  }
  return clone;
}

// How good is this sheet for `team`? Score first, then shot-stone proximity,
// then guards standing in front of counting stones.
export function evaluate(state, team) {
  const { team: scorer, points } = scoreEnd(state);
  let value = 0;
  if (scorer === team) value += points * 100;
  else if (scorer >= 0) value -= points * 100;
  for (const s of liveStones(state)) {
    const d = distToButton(s);
    if (inHouse(s)) value += (s.team === team ? 1 : -1) * Math.max(0, 60 - d * 0.5);
    else if (s.y > SHEET.houseY + 40 && s.y < SHEET.hogY && Math.abs(s.x - SHEET.centerX) < 90) {
      value += s.team === team ? 7 : -7; // a guard on the centre line
    }
  }
  return value;
}

export function chooseShot(state, team) {
  const rng = state.rng;
  const mine = liveStones(state).filter((s) => s.team === team);
  const theirs = liveStones(state).filter((s) => s.team !== team);
  const theirInHouse = theirs.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  const myInHouse = mine.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  const stonesThrown = state.thrown[team];
  const behind = state.totals[team] < state.totals[1 - team];
  const candidates = [];
  const add = (kind, shot, sweep = false) => candidates.push({ kind, shot, sweep });

  // Draws: button, and either side of it to hide behind guards.
  for (const spin of [1, -1]) {
    // Draws are swept in, so simulate them swept — the call matches execution.
    add('draw', shotTo(SHEET.houseX + rng.jitter(10), SHEET.houseY + rng.jitter(14), spin, 1, true), true);
    add('draw', shotTo(SHEET.houseX - 52, SHEET.houseY - 18, spin, 1, true), true);
    add('draw', shotTo(SHEET.houseX + 52, SHEET.houseY - 18, spin, 1, true), true);
    add('draw', shotTo(SHEET.houseX, SHEET.houseY + 58, spin, 1, true), true); // top of the house
  }
  // Centre guard, the classic opener — especially with hammer late.
  add('guard', shotTo(SHEET.centerX + rng.jitter(8), SHEET.guardY, rng.chance(0.5) ? 1 : -1));
  add('guard', shotTo(SHEET.centerX - 44, SHEET.guardY + 36, 1));
  add('guard', shotTo(SHEET.centerX + 44, SHEET.guardY + 36, -1));
  // Takeouts on their best stones, firmer weight, low curl.
  for (const target of theirInHouse.slice(0, 3)) {
    for (const spin of [0.35, -0.35]) {
      const shot = shotTo(target.x, target.y, spin, 1.55);
      add('takeout', shot);
    }
    // Hit-and-roll toward the button.
    add('hit-roll', shotTo(target.x + (target.x < SHEET.houseX ? 18 : -18), target.y, 0.6, 1.3));
  }
  // Freeze onto their shot stone when a takeout looks blocked.
  if (theirInHouse[0]) {
    const t = theirInHouse[0];
    add('freeze', shotTo(t.x, t.y + STONE_R * 2 + 2, t.x < SHEET.houseX ? -1 : 1, 1, true), true);
  }
  // Peel a guard that is protecting their stone.
  const theirGuard = theirs.find((s) => !inHouse(s) && s.y > SHEET.houseY + 60 &&
    s.y < SHEET.hogY && Math.abs(s.x - SHEET.centerX) < 70);
  if (theirGuard && theirInHouse.length > 0 && myInHouse.length === 0) {
    add('peel', shotTo(theirGuard.x, theirGuard.y, 0.3, 1.7));
  }

  let best = null;
  for (const c of candidates) {
    const result = simulate(state, team, c.shot, c.sweep);
    let value = evaluate(result, team);
    // Strategic seasoning the raw sheet value cannot see.
    if (c.kind === 'guard' && stonesThrown < 2 && state.hammer === team) value += 16;
    if (c.kind === 'guard' && myInHouse.length > 0 && theirInHouse.length === 0) value += 22;
    if (c.kind === 'takeout' && behind) value += 10;
    if (c.kind === 'draw' && state.hammer !== team && stonesThrown >= 6) value += 8;
    value += rng.jitter(3); // variety between equally good calls
    if (!best || value > best.value) best = { ...c, value };
  }
  // Execute with error: good club curler, not a robot. Error shrinks a
  // little when Teal is behind and concentrating.
  const focus = behind ? 0.75 : 1;
  best.shot = {
    angle: best.shot.angle + rng.jitter(0.011 * focus),
    power: Math.max(3, Math.min(100, best.shot.power + rng.jitter(2.6 * focus))),
    spin: best.shot.spin,
  };
  best.sweep = best.kind === 'draw' || best.kind === 'freeze';
  return best;
}

export const AI_CALLS = {
  draw: 'Teal calls a draw to the house…',
  guard: 'Teal puts up a guard…',
  takeout: 'Teal goes for the takeout…',
  'hit-roll': 'Teal calls hit-and-roll…',
  freeze: 'Teal freezes onto the shot stone…',
  peel: 'Teal peels the guard…',
};
