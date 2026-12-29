// Ember Ice world: match state, stone physics, scoring and turn flow.
// Pure logic with no DOM access, so Node can simulate whole ends headlessly
// for validation and the screenshot scenes can be built from the same code.

import { SHEET, STONE_R, STONES_PER_END, PHYS, powerToSpeed } from './config.js';
import { makeRng } from './random.js';

let stoneSeq = 0;

export function makeStone(team, x, y) {
  return {
    id: ++stoneSeq, team, x, y, vx: 0, vy: 0, spin: 0,
    moving: false, out: false, thrown: false, angle: 0,
  };
}

export function createMatch({ ends = 8, seed = 1, playerTeam = 0 } = {}) {
  const state = {
    seed, rng: makeRng(seed),
    phase: 'title', // title | aim | sliding | endDone | matchDone
    totalEnds: ends, end: 1, extraEnd: false,
    hammer: 1 - playerTeam, // AI starts with hammer; player throws first
    playerTeam,
    scores: [[], []], totals: [0, 0],
    stones: [], thrown: [0, 0], turnTeam: playerTeam,
    aimAngle: 0, aimPower: 42, spinChoice: 1, charging: false, chargeDir: 1,
    sweeping: false, sweepEnergy: 0, brushTrail: [],
    activeStone: null, aiTimer: 0, aiPlan: null,
    message: '', messageT: 0, lastEndSummary: '',
    paused: false, help: false, muted: false,
    time: 0, throwCount: 0, collisions: [],
    winner: null, shotMode: null,
  };
  return state;
}

export function startMatch(state, ends) {
  state.totalEnds = ends;
  state.end = 1; state.extraEnd = false;
  state.scores = [[], []]; state.totals = [0, 0];
  state.hammer = 1 - state.playerTeam;
  state.winner = null;
  startEnd(state);
}

export function startEnd(state) {
  state.stones = [];
  state.thrown = [0, 0];
  state.brushTrail = [];
  state.activeStone = null;
  state.aiPlan = null;
  // The team without hammer throws first; hammer throws the last stone.
  state.turnTeam = 1 - state.hammer;
  state.phase = 'aim';
  state.aimAngle = 0; state.spinChoice = 1;
  setMessage(state, `End ${state.end}${state.extraEnd ? ' (extra)' : ''} — ${state.turnTeam === state.playerTeam ? 'you throw first' : 'Teal throws first'}`);
  if (state.turnTeam !== state.playerTeam) state.aiTimer = 1.1;
}

export function setMessage(state, text, seconds = 3.2) {
  state.message = text;
  state.messageT = seconds;
}

export const stonesLeft = (state, team) => STONES_PER_END - state.thrown[team];
export const liveStones = (state) => state.stones.filter((s) => !s.out);
export const anyMoving = (state) => state.stones.some((s) => s.moving && !s.out);

// Deliver a stone for `team`. angle is radians from straight up the sheet
// (positive = toward the right side of the sheet), power 0..100, spin -1..1
// (positive curls right as it slows, like a clockwise handle viewed above).
export function deliver(state, team, angle, power, spin) {
  const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
  const speed = powerToSpeed(power);
  stone.vx = Math.sin(angle) * speed;
  stone.vy = -Math.cos(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.thrown = true;
  state.stones.push(stone);
  state.thrown[team]++;
  state.throwCount++;
  state.activeStone = stone;
  state.phase = 'sliding';
  state.charging = false;
  state.brushTrail = [];
  return stone;
}

// One physics step. `sweeping` applies to the delivered stone while it moves:
// sweeping polishes the ice ahead of it, cutting friction and curl.
export function stepPhysics(state, dt, sweeping = false) {
  state.collisions.length = 0;
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) stepOnce(state, h, sweeping);
  // Brush trail fades with time; points are stamped while sweeping.
  for (const p of state.brushTrail) p.life -= dt;
  state.brushTrail = state.brushTrail.filter((p) => p.life > 0);
  if (sweeping && state.activeStone?.moving) {
    const s = state.activeStone;
    state.brushTrail.push({ x: s.x, y: s.y + STONE_R + 6, life: 2.6, w: 26 + state.sweepEnergy * 14 });
    if (state.brushTrail.length > 220) state.brushTrail.splice(0, state.brushTrail.length - 220);
  }
}

function stepOnce(state, dt, sweeping) {
  const stones = liveStones(state);
  for (const s of stones) {
    if (!s.moving) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed < PHYS.stopSpeed) { stopStone(state, s); continue; }
    const isActive = s === state.activeStone;
    const friction = isActive && sweeping ? PHYS.sweepFriction : PHYS.friction;
    // Curl: lateral acceleration perpendicular to travel, growing in effect
    // as the stone slows (the classic curling bend late in the slide).
    if (s.spin !== 0) {
      const curlScale = isActive && sweeping ? PHYS.sweepCurlScale : 1;
      const lat = s.spin * PHYS.curlAccel * curlScale * Math.min(1, 90 / (speed + 30));
      const px = -s.vy / speed, py = s.vx / speed; // right-hand perpendicular
      s.vx += px * lat * dt;
      s.vy += py * lat * dt;
      s.spin *= Math.max(0, 1 - PHYS.spinDecay * dt);
      s.angle += s.spin * dt * 1.6;
    }
    const ns = Math.max(0, speed - friction * dt);
    if (ns < PHYS.stopSpeed) { s.vx = 0; s.vy = 0; stopStone(state, s); continue; }
    s.vx *= ns / speed; s.vy *= ns / speed;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // Off the sheet sideways or through the back: out of play.
    if (s.x < SHEET.left - STONE_R || s.x > SHEET.right + STONE_R ||
        s.y < SHEET.top - STONE_R || s.y > SHEET.bottom + STONE_R) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
    }
  }
  // Stone-on-stone: equal masses, elastic along the line of centres.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const impulse = -(1 + PHYS.restitution) * along / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = Math.hypot(a.vx, a.vy) >= PHYS.stopSpeed;
        b.moving = Math.hypot(b.vx, b.vy) >= PHYS.stopSpeed;
        // A struck stone picks up a whisper of the striker's handle.
        b.spin = (a.spin || 0) * 0.25;
        state.collisions.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: Math.abs(along) });
      }
    }
  }
}

function stopStone(state, s) {
  s.moving = false; s.vx = 0; s.vy = 0;
  // Hogged: a delivered stone that stops short of the far hog line without
  // touching another stone is removed, as is one that stops behind the back
  // line. (Free-guard-zone removals are simplified away; guards stand.)
  const touched = state.stones.some((o) => o !== s && !o.out &&
    Math.hypot(o.x - s.x, o.y - s.y) < STONE_R * 2 + 2);
  if (s === state.activeStone && !touched) {
    if (s.y - STONE_R > SHEET.hogY) { s.out = true; setMessage(state, 'Hogged — short of the hog line, stone removed'); }
    else if (s.y + STONE_R < SHEET.backY) { s.out = true; setMessage(state, 'Through the house — stone removed'); }
  }
}

// Distance from the button; a stone counts if any part is in the house.
export const distToButton = (s) => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
export const inHouse = (s) => !s.out && distToButton(s) < SHEET.houseR + STONE_R;

// Classic scoring: only one team scores — the team with the stone closest
// to the button counts every stone closer than the opponent's best.
export function scoreEnd(state) {
  const inPlay = liveStones(state).filter(inHouse)
    .map((s) => ({ team: s.team, d: distToButton(s) }))
    .sort((a, b) => a.d - b.d);
  if (inPlay.length === 0) return { team: -1, points: 0 };
  const winner = inPlay[0].team;
  const oppBest = inPlay.find((s) => s.team !== winner)?.d ?? Infinity;
  const points = inPlay.filter((s) => s.team === winner && s.d < oppBest).length;
  return { team: winner, points };
}

// Called when every stone has stopped after a delivery. Advances the turn,
// or closes the end / match. Returns an event string for sound/message use.
export function settleAfterThrow(state) {
  state.activeStone = null;
  state.sweeping = false;
  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown < STONES_PER_END * 2) {
    state.turnTeam = 1 - state.turnTeam;
    state.phase = 'aim';
    state.aimAngle = 0;
    if (state.turnTeam !== state.playerTeam) state.aiTimer = 1.15;
    return 'next';
  }
  // End complete: score it, hammer passes to the team that did not score
  // (a blank end keeps the hammer where it is).
  const { team, points } = scoreEnd(state);
  state.scores[0].push(team === 0 ? points : 0);
  state.scores[1].push(team === 1 ? points : 0);
  if (team >= 0) state.totals[team] += points;
  const names = ['Ember', 'Teal'];
  state.lastEndSummary = team < 0
    ? `End ${state.end} blanked — no stones in the house. Hammer stays with ${names[state.hammer]}.`
    : `${names[team]} score ${points} in end ${state.end}.`;
  if (team >= 0) state.hammer = 1 - team;
  const endsPlayed = state.scores[0].length;
  if (endsPlayed >= state.totalEnds) {
    if (state.totals[0] === state.totals[1]) {
      state.extraEnd = true;
      state.end++;
      state.phase = 'endDone';
      state.lastEndSummary += ' Tied — an extra end decides it!';
      return 'extra';
    }
    state.winner = state.totals[0] > state.totals[1] ? 0 : 1;
    state.phase = 'matchDone';
    return 'match';
  }
  state.end++;
  state.phase = 'endDone';
  return 'end';
}

// Trajectory preview: simulate a ghost stone (no collisions) and sample
// points along its path, stopping the dotted line part-way for fairness.
export function previewPath(angle, power, spin, fraction = 0.62) {
  const pts = [];
  let x = SHEET.centerX, y = SHEET.hackY;
  const speed0 = powerToSpeed(power);
  let vx = Math.sin(angle) * speed0, vy = -Math.cos(angle) * speed0;
  let s = spin;
  const dt = 1 / 60;
  const totalTime = speed0 / PHYS.friction;
  const steps = Math.floor(totalTime * fraction / dt);
  for (let i = 0; i < steps; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed < PHYS.stopSpeed) break;
    if (s !== 0) {
      const lat = s * PHYS.curlAccel * Math.min(1, 90 / (speed + 30));
      vx += (-vy / speed) * lat * dt;
      vy += (vx / speed) * lat * dt;
      s *= Math.max(0, 1 - PHYS.spinDecay * dt);
    }
    const ns = Math.max(0, speed - PHYS.friction * dt);
    vx *= ns / speed; vy *= ns / speed;
    x += vx * dt; y += vy * dt;
    if (i % 4 === 0) pts.push({ x, y });
  }
  return pts;
}
