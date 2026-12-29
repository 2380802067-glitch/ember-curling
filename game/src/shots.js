// Deterministic screenshot scenes (?shot=start|play|sweep|end&seed=1).
// Each scene is a real match state built with the game's own world code —
// stones placed mid-end, a delivered stone mid-slide with its brush trail
// stamped by the physics step — then frozen for the camera.

import { SHEET } from './config.js';
import { createMatch, startMatch, makeStone, deliver, stepPhysics, setMessage } from './world.js';
import { makeRng } from './random.js';

function place(state, team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.thrown = true;
  s.angle = angle;
  state.stones.push(s);
  state.thrown[team]++;
  return s;
}

// A believable mid-end: Ember counting two, Teal shot stone on the button
// edge, guards up, both teams still holding stones.
function midEnd(state, rng) {
  state.end = 5;
  state.scores = [[2, 0, 1, 0], [0, 1, 0, 2]];
  state.totals = [3, 3];
  state.hammer = 0;
  place(state, 0, SHEET.houseX - 26, SHEET.houseY - 14, 0.7);   // Ember near button
  place(state, 1, SHEET.houseX + 34, SHEET.houseY + 22, -0.5);  // Teal in the 8-foot
  place(state, 0, SHEET.houseX + 58, SHEET.houseY - 44, 1.9);   // Ember counter
  place(state, 1, SHEET.houseX - 66, SHEET.houseY + 40, 2.6);   // Teal wide
  place(state, 0, SHEET.centerX - 58, SHEET.guardY + 6, 0.2);   // Ember corner guard
  place(state, 1, SHEET.centerX + 52, SHEET.guardY + 64, -1.1); // Teal guard
  place(state, 0, SHEET.houseX - 8, SHEET.houseY + 74, 3.4);    // Ember top house
  void rng;
}

export function shotScene(name, seed = 1) {
  const state = createMatch({ ends: 8, seed });
  const rng = makeRng(seed);
  state.shotMode = name;
  if (name === 'start') {
    state.phase = 'title';
    state.hammer = 1; // Teal has first hammer, Ember throws first
    state.message = 'Eight ends, hammer with Teal. Press 2 to begin.';
    void rng;
    return state;
  }
  startMatch(state, 8);
  midEnd(state, rng);
  if (name === 'play' || name === 'sweep') {
    // Ember's stone is away, curling in with the sweepers on it: run the
    // real physics with sweeping on so the brush trail is genuine.
    state.turnTeam = 0;
    state.aimPower = 44;
    state.spinChoice = 1;
    const stone = deliver(state, 0, -0.055, 47, 1);
    state.sweeping = true;
    state.sweepEnergy = 0.85;
    const steps = name === 'sweep' ? 96 : 138;
    for (let i = 0; i < steps; i++) {
      state.time += 1 / 60;
      stepPhysics(state, 1 / 60, true);
    }
    state.sweeping = true;
    state.sweepEnergy = 0.9;
    setMessage(state, name === 'sweep'
      ? 'SWEEP! Ember is sweeping the draw in — end 5, hammer Ember, 3–3.'
      : 'End 5 · hammer Ember · score 3–3 — the draw curls toward the button.');
    void stone;
    return state;
  }
  // end: the completed scoreboard moment after end 5.
  state.scores = [[2, 0, 1, 0, 2], [0, 1, 0, 2, 0]];
  state.totals = [5, 3];
  state.end = 6;
  state.hammer = 1;
  state.thrown = [8, 8];
  state.phase = 'endDone';
  state.lastEndSummary = 'Ember score 2 in end 5.';
  state.message = 'End 5 done — Ember 5, Teal 3. Hammer passes to Teal.';
  return state;
}
