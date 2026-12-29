// Ember Ice — Curling Clash: browser wiring. Input, the game loop, AI turns,
// sweeping, sound triggers and the ?shot= screenshot scenes.

import { VIEW, SHEET } from './config.js';
import {
  createMatch, startMatch, startEnd, deliver, stepPhysics,
  settleAfterThrow, anyMoving, setMessage,
} from './world.js';
import { chooseShot, AI_CALLS } from './ai.js';
import { render } from './render.js';
import { SoundBank } from './audio.js';
import { shotScene } from './shots.js';
import { seedFromString } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam === null ? (Date.now() % 100000) :
  (/^\d+$/.test(seedParam) ? Number(seedParam) : seedFromString(seedParam));
const shot = params.get('shot');

let state = shot ? shotScene(shot, seed) : createMatch({ ends: 8, seed });
state.message = shot ? state.message : 'Welcome to Ember Ice. Pick a match length to begin.';
let mouse = { x: VIEW.w / 2, y: 300, down: false, lastX: 0, lastY: 0, scrub: 0 };
let spaceDown = false;
let lastChargeTick = 0;
let sweepSoundT = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
  const ox = (rect.width - VIEW.w * scale) / 2;
  const oy = (rect.height - VIEW.h * scale) / 2;
  return {
    x: (event.clientX - rect.left - ox) / scale,
    y: (event.clientY - rect.top - oy) / scale,
  };
}

const yourAim = () => state.phase === 'aim' && state.turnTeam === state.playerTeam && !state.paused && !state.help;
const yourSlide = () => state.phase === 'sliding' && state.activeStone &&
  state.activeStone.team === state.playerTeam && state.activeStone.moving;

function beginCharge() {
  if (!yourAim() || state.charging) return;
  state.charging = true;
  state.chargeDir = 1;
  state.aimPower = Math.max(6, Math.min(state.aimPower, 30));
}

function releaseThrow() {
  if (!state.charging) return;
  state.charging = false;
  if (!yourAim()) return;
  deliver(state, state.playerTeam, state.aimAngle, state.aimPower, state.spinChoice);
  sound.ensure(); sound.release();
  setMessage(state, 'Stone away! Hold mouse or Space to sweep it in.');
  announce('Stone delivered. Hold to sweep.');
}

function announce(text) { if (statusEl) statusEl.textContent = text; }

canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  mouse.scrub = Math.min(1, mouse.scrub + Math.hypot(p.x - mouse.lastX, p.y - mouse.lastY) / 260);
  mouse.lastX = p.x; mouse.lastY = p.y;
  mouse.x = p.x; mouse.y = p.y;
  if (yourAim() && !state.charging) {
    // Aim line follows the pointer up the sheet.
    const dx = p.x - SHEET.centerX;
    const dy = Math.max(90, SHEET.hackY - p.y);
    state.aimAngle = Math.max(-0.32, Math.min(0.32, Math.atan2(dx, dy)));
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  const p = toLogical(event);
  mouse.down = true; mouse.x = p.x; mouse.y = p.y;
  if (state.help) { state.help = false; return; }
  if (state.phase === 'title') { startMatch(state, 8); sound.click(); announce('Match started. Your throw.'); return; }
  if (state.phase === 'endDone') { advanceEnd(); return; }
  if (state.phase === 'matchDone') { state = createMatch({ ends: 8, seed: seed + state.throwCount }); return; }
  // Curl buttons on the right panel.
  if (p.y > 508 && p.y < 556 && p.x > 870) {
    const idx = Math.floor((p.x - 876) / 122);
    if (idx >= 0 && idx <= 2) { state.spinChoice = [-1, 0, 1][idx]; sound.click(); return; }
  }
  beginCharge();
});

window.addEventListener('pointerup', () => {
  mouse.down = false;
  if (state.charging) releaseThrow();
});

function advanceEnd() {
  startEnd(state);
  sound.click();
  announce(`End ${state.end}. ${state.turnTeam === state.playerTeam ? 'Your throw.' : 'Teal to throw.'}`);
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  sound.ensure();
  if (key === 'h') { state.help = !state.help; return; }
  if (key === 'escape') { state.help = false; state.paused = false; return; }
  if (key === 'm') { state.muted = !state.muted; sound.setMuted(state.muted); return; }
  if (key === 'p' && state.phase !== 'title') { state.paused = !state.paused; return; }
  if (key === 'r') {
    const ends = state.totalEnds || 8;
    state = createMatch({ ends, seed: seed + 7919 + state.throwCount });
    startMatch(state, ends);
    setMessage(state, 'Fresh sheet — new match. You throw first.');
    return;
  }
  if (state.phase === 'title' && ['1', '2', '3'].includes(key)) {
    startMatch(state, [4, 8, 10][Number(key) - 1]);
    sound.click();
    announce(`Match started, ${state.totalEnds} ends. Your throw.`);
    return;
  }
  if ((state.phase === 'endDone') && (key === ' ' || key === 'enter')) { advanceEnd(); return; }
  if (state.paused || state.help) return;
  if (key === 'q') state.spinChoice = -1;
  else if (key === 'e') state.spinChoice = 1;
  else if (key === 'arrowleft') state.aimAngle = Math.max(-0.32, state.aimAngle - 0.006);
  else if (key === 'arrowright') state.aimAngle = Math.min(0.32, state.aimAngle + 0.006);
  else if (key === 'arrowup') state.aimPower = Math.min(100, state.aimPower + 2);
  else if (key === 'arrowdown') state.aimPower = Math.max(0, state.aimPower - 2);
  else if (key === ' ' && !spaceDown) { spaceDown = true; beginCharge(); }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    spaceDown = false;
    if (state.charging) releaseThrow();
  }
});

function aiTurn(dt) {
  if (state.phase !== 'aim' || state.turnTeam === state.playerTeam) return;
  if (!state.aiPlan) {
    state.aiPlan = chooseShot(state, state.turnTeam);
    setMessage(state, AI_CALLS[state.aiPlan.kind] || 'Teal is lining up…');
  }
  // Show Teal's line briefly, then deliver.
  state.aimAngle = state.aiPlan.shot.angle;
  state.aimPower = state.aiPlan.shot.power;
  state.spinChoice = state.aiPlan.shot.spin > 0.1 ? 1 : state.aiPlan.shot.spin < -0.1 ? -1 : 0;
  state.aiTimer -= dt;
  if (state.aiTimer <= 0) {
    const plan = state.aiPlan;
    state.aiPlan = null;
    deliver(state, state.turnTeam, plan.shot.angle, plan.shot.power, plan.shot.spin);
    state.aiSweep = plan.sweep;
    sound.release();
  }
}

function update(dt) {
  if (state.paused || state.help || shot) return;
  state.time += dt;
  if (state.messageT > 0) state.messageT -= dt;
  mouse.scrub = Math.max(0, mouse.scrub - dt * 1.6);

  if (state.charging && yourAim()) {
    state.aimPower += state.chargeDir * dt * 62;
    if (state.aimPower >= 100) { state.aimPower = 100; state.chargeDir = -1; }
    if (state.aimPower <= 4) { state.aimPower = 4; state.chargeDir = 1; }
    if (Math.abs(state.aimPower - lastChargeTick) > 9) {
      lastChargeTick = state.aimPower;
      sound.chargeTick(state.aimPower);
    }
  }

  aiTurn(dt);

  if (state.phase === 'sliding') {
    const mine = yourSlide();
    const aiSweeping = state.activeStone && state.activeStone.team !== state.playerTeam &&
      state.aiSweep && state.activeStone.moving && state.activeStone.y > SHEET.houseY + 30;
    state.sweeping = Boolean((mine && (mouse.down || spaceDown || mouse.scrub > 0.55)) || aiSweeping);
    state.sweepEnergy = Math.max(0, Math.min(1,
      state.sweepEnergy + (state.sweeping ? dt * 2.4 : -dt * 1.1)));
    if (state.sweeping) {
      sweepSoundT -= dt;
      if (sweepSoundT <= 0) { sweepSoundT = 0.22; sound.sweepTick(); }
    }
    stepPhysics(state, dt, state.sweeping);
    for (const hit of state.collisions) if (hit.force > 14) sound.clack(hit.force);
    const fastest = Math.max(0, ...state.stones.filter((s) => s.moving && !s.out)
      .map((s) => Math.hypot(s.vx, s.vy)));
    sound.setRumble(fastest / 380);
    if (!anyMoving(state)) {
      sound.setRumble(0);
      const event = settleAfterThrow(state);
      state.aimPower = 42;
      if (event === 'end' || event === 'extra') {
        sound.score(state.scores[state.playerTeam].at(-1) || 0);
        setMessage(state, state.lastEndSummary, 6);
        announce(state.lastEndSummary);
      } else if (event === 'match') {
        sound.fanfare(state.winner === state.playerTeam);
        setMessage(state, state.winner === state.playerTeam
          ? 'Ember wins the match!' : 'Teal wins the match.', 8);
        announce(state.message);
      } else {
        announce(state.turnTeam === state.playerTeam ? 'Your throw.' : 'Teal to throw.');
      }
    }
  } else {
    state.sweeping = false;
    state.sweepEnergy = Math.max(0, state.sweepEnergy - dt * 1.4);
    sound.setRumble(0);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a141f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.w * scale) / 2, (canvas.height - VIEW.h * scale) / 2);
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
