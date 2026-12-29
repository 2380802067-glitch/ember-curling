// Headless validation for Ember Ice: physics, scoring, AI and a full end,
// simulated with the game's own world code. Run: node validate.mjs

import { SHEET, DRAW_POWER } from './game/src/config.js';
import {
  createMatch, startMatch, deliver, stepPhysics, settleAfterThrow,
  scoreEnd, makeStone, anyMoving, distToButton, inHouse,
} from './game/src/world.js';
import { chooseShot, shotTo } from './game/src/ai.js';
import { shotScene } from './game/src/shots.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  ok ? pass++ : fail++;
};

function slide(state, sweeping = false) {
  for (let t = 0; t < 16 && anyMoving(state); t += 1 / 60) stepPhysics(state, 1 / 60, sweeping);
}

// 1. A straight draw at draw weight stops in the house near the button.
{
  const s = createMatch({ seed: 7 }); startMatch(s, 8);
  const stone = deliver(s, 0, 0, DRAW_POWER, 0);
  slide(s);
  check('draw weight reaches the house', inHouse(stone) && !stone.out,
    `stopped ${distToButton(stone).toFixed(0)}px from button at power ${DRAW_POWER}`);
  check('draw stops near the button', distToButton(stone) < 46, `${distToButton(stone).toFixed(0)}px`);
}

// 2. Curl bends the stone sideways; sweeping straightens and extends it.
{
  const run = (spin, sweep) => {
    const s = createMatch({ seed: 7 }); startMatch(s, 8);
    const stone = deliver(s, 0, 0, DRAW_POWER, spin);
    slide(s, sweep);
    return stone;
  };
  const curled = run(1, false), swept = run(1, true), straight = run(0, false);
  check('right handle curls right', curled.x > straight.x + 14,
    `curl x=${curled.x.toFixed(0)} vs straight x=${straight.x.toFixed(0)}`);
  check('sweeping carries the stone further', swept.y < curled.y - 18,
    `swept y=${swept.y.toFixed(0)} vs unswept y=${curled.y.toFixed(0)}`);
  check('sweeping reduces curl', Math.abs(swept.x - SHEET.centerX) < Math.abs(curled.x - SHEET.centerX));
}

// 3. Collision transfers momentum: a takeout removes the target stone.
{
  const s = createMatch({ seed: 3 }); startMatch(s, 8);
  const target = makeStone(1, SHEET.houseX, SHEET.houseY);
  target.thrown = true; s.stones.push(target); s.thrown[1]++;
  const shot = shotTo(SHEET.houseX, SHEET.houseY, 0, 1.6);
  deliver(s, 0, shot.angle, shot.power, 0);
  slide(s);
  check('takeout moves the target out of the house', !inHouse(target) || target.out,
    `target ${distToButton(target).toFixed(0)}px from button, out=${target.out}`);
}

// 4. Scoring: closest team counts only stones nearer than opponent best.
{
  const s = createMatch({ seed: 1 }); startMatch(s, 8);
  const put = (team, dx, dy) => { const st = makeStone(team, SHEET.houseX + dx, SHEET.houseY + dy); st.thrown = true; s.stones.push(st); };
  put(0, 8, 0); put(0, -30, 10); put(1, 44, 0); put(0, 80, 0); put(1, 0, 200);
  const r = scoreEnd(s);
  check('scoring counts 2 for Ember', r.team === 0 && r.points === 2, JSON.stringify(r));
  const blank = createMatch({ seed: 1 }); startMatch(blank, 8);
  check('empty house is a blank end', scoreEnd(blank).points === 0);
}

// 5. Hogged stone is removed.
{
  const s = createMatch({ seed: 5 }); startMatch(s, 8);
  const stone = deliver(s, 0, 0, 0, 0);
  slide(s);
  check('short stone is hogged/removed', stone.out === true, `y=${stone.y.toFixed(0)}`);
}

// 6. AI chooses a legal shot and can throw it.
{
  const s = createMatch({ seed: 11 }); startMatch(s, 8);
  s.turnTeam = 1;
  const plan = chooseShot(s, 1);
  check('AI picks a shot', Boolean(plan && plan.kind && plan.shot.power > 0), plan.kind);
  const stone = deliver(s, 1, plan.shot.angle, plan.shot.power, plan.shot.spin);
  slide(s, plan.sweep);
  check('AI stone stays in play or guards', !stone.out || plan.kind === 'takeout',
    `${plan.kind} ended y=${stone.y.toFixed(0)} out=${stone.out}`);
}

// 7. A full end completes: 16 stones, score recorded, hammer logic sane.
{
  const s = createMatch({ seed: 42 }); startMatch(s, 8);
  let guard = 0;
  while (s.phase === 'aim' && guard++ < 40) {
    const team = s.turnTeam;
    if (team === s.playerTeam) {
      const shot = shotTo(SHEET.houseX + (guard % 3 - 1) * 30, SHEET.houseY, guard % 2 ? 1 : -1);
      deliver(s, team, shot.angle, shot.power, shot.spin);
      slide(s, true);
    } else {
      const plan = chooseShot(s, team);
      deliver(s, team, plan.shot.angle, plan.shot.power, plan.shot.spin);
      slide(s, plan.sweep);
    }
    settleAfterThrow(s);
  }
  check('full end completes (16 stones)', s.thrown[0] + s.thrown[1] === 16,
    `thrown ${s.thrown}, phase ${s.phase}`);
  check('end score recorded', s.scores[0].length === 1 && s.scores[1].length === 1,
    `scores ${JSON.stringify(s.scores)} totals ${s.totals}`);
}

// 8. A whole 4-end match finishes with a winner (extra end if tied).
{
  const s = createMatch({ seed: 99 }); startMatch(s, 4);
  let guard = 0;
  while (s.phase !== 'matchDone' && guard++ < 300) {
    if (s.phase === 'endDone') { const { startEnd } = await import('./game/src/world.js'); startEnd(s); continue; }
    const team = s.turnTeam;
    const plan = chooseShot(s, team);
    deliver(s, team, plan.shot.angle, plan.shot.power, plan.shot.spin);
    slide(s, plan.sweep);
    settleAfterThrow(s);
  }
  check('full match finishes with a winner', s.phase === 'matchDone' && s.winner !== null,
    `final ${s.totals} after ${s.scores[0].length} ends`);
}

// 9. Screenshot scenes build and the cover shows both teams + brush trail.
{
  for (const name of ['start', 'play', 'sweep', 'end']) {
    const s = shotScene(name, 1);
    check(`shot scene ${name} builds`, Boolean(s && s.phase), `phase=${s.phase} stones=${s.stones.length}`);
  }
  const cover = shotScene('play', 1);
  const teams = new Set(cover.stones.filter((x) => !x.out).map((x) => x.team));
  check('cover has both teams stones', teams.size === 2);
  check('cover has a brush trail', cover.brushTrail.length > 40, `${cover.brushTrail.length} points`);
  check('cover active stone is mid-slide', Boolean(cover.activeStone?.moving),
    `at y=${cover.activeStone?.y.toFixed(0)}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
