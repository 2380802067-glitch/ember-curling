// Ember Ice renderer: paints the whole 1280x720 scene from match state.
// Pure canvas drawing with no DOM access, so the same code renders in the
// browser and in the headless screenshot scenes.

import { VIEW, SHEET, STONE_R, STONES_PER_END, TEAMS, COLORS, DRAW_POWER } from './config.js';
import { previewPath, scoreEnd, stonesLeft } from './world.js';

const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic speckle so the ice texture is identical every frame.
function speckle(i, salt) {
  let n = (i * 2654435761 + salt * 40503) >>> 0;
  n ^= n >> 13; n = Math.imul(n, 1274126177); n ^= n >> 16;
  return (n >>> 0) / 4294967296;
}

function drawSheet(ctx, state) {
  // Boards / surround
  ctx.fillStyle = '#24384c';
  rr(ctx, SHEET.left - 14, SHEET.top - 10, SHEET.width + 28, SHEET.bottom - SHEET.top + 20, 18);
  ctx.fill();
  ctx.strokeStyle = '#3d5a74'; ctx.lineWidth = 2; ctx.stroke();
  // Ice
  const grad = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  grad.addColorStop(0, '#e8f3f8');
  grad.addColorStop(0.5, '#d7e9f1');
  grad.addColorStop(1, '#c9dfec');
  ctx.fillStyle = grad;
  rr(ctx, SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top, 10);
  ctx.fill();
  ctx.save();
  rr(ctx, SHEET.left, SHEET.top, SHEET.width, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  // Pebble texture + skate scratches
  for (let i = 0; i < 520; i++) {
    const x = SHEET.left + speckle(i, 1) * SHEET.width;
    const y = SHEET.top + speckle(i, 2) * (SHEET.bottom - SHEET.top);
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.35)' : 'rgba(140,175,195,0.28)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const x = SHEET.left + speckle(i, 3) * SHEET.width;
    const y = SHEET.top + speckle(i, 4) * (SHEET.bottom - SHEET.top);
    const len = 24 + speckle(i, 5) * 70;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (speckle(i, 6) - 0.5) * 14, y + len); ctx.stroke();
  }
  // Centre line and side lines
  ctx.strokeStyle = 'rgba(90,130,160,0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath(); ctx.moveTo(SHEET.centerX, SHEET.top + 6); ctx.lineTo(SHEET.centerX, SHEET.bottom - 6); ctx.stroke();
  ctx.setLineDash([]);
  // House rings: blue, white, red, button
  const ringColors = [COLORS.houseBlue, COLORS.houseWhite, COLORS.houseRed, COLORS.houseWhite];
  SHEET.ringR.forEach((r, i) => {
    ctx.beginPath();
    ctx.arc(SHEET.houseX, SHEET.houseY, r, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,90,115,0.55)';
    ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(SHEET.houseX, SHEET.houseY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.houseRed; ctx.fill();
  // Tee, back and hog lines
  const line = (y, color, w = 3) => {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(SHEET.left + 4, y); ctx.lineTo(SHEET.right - 4, y); ctx.stroke();
  };
  line(SHEET.teeY, 'rgba(70,105,135,0.5)', 2);
  line(SHEET.backY, 'rgba(70,105,135,0.75)');
  line(SHEET.hogY, '#c73e3a', 5);
  text(ctx, 'HOG LINE', SHEET.left + 10, SHEET.hogY - 13, 11, 'rgba(160,50,45,0.85)', 'left', 700);
  text(ctx, 'BACK LINE', SHEET.left + 10, SHEET.backY - 13, 11, 'rgba(70,105,135,0.9)', 'left', 700);
  // Free guard zone shading between hog line and tee
  ctx.fillStyle = 'rgba(242,177,52,0.07)';
  ctx.fillRect(SHEET.left, SHEET.teeY, SHEET.width, SHEET.hogY - SHEET.teeY);
  // Hack: the foothold the delivery slides from
  ctx.fillStyle = '#33475c';
  rr(ctx, SHEET.centerX - 34, SHEET.hackY + 14, 68, 12, 5); ctx.fill();
  ctx.fillStyle = '#5a748c';
  rr(ctx, SHEET.centerX - 26, SHEET.hackY + 17, 20, 6, 3); ctx.fill();
  rr(ctx, SHEET.centerX + 6, SHEET.hackY + 17, 20, 6, 3); ctx.fill();
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  // Polished streak left by the brushes: a pale glossy ribbon behind the stone.
  for (const p of state.brushTrail) {
    const a = Math.max(0, Math.min(0.26, p.life / 2.6 * 0.26));
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.w, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.w * 0.55, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(190,225,245,${a * 0.9})`;
    ctx.fill();
  }
  // Brush strokes: short angled hatch marks across the ribbon.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  state.brushTrail.forEach((p, i) => {
    if (i % 3) return;
    ctx.beginPath();
    ctx.moveTo(p.x - p.w * 0.8, p.y + 5);
    ctx.lineTo(p.x + p.w * 0.8, p.y - 5);
    ctx.stroke();
  });
}

function drawStone(ctx, s, highlight = false) {
  // Shadow
  ctx.beginPath();
  ctx.ellipse(s.x + 3, s.y + 5, STONE_R, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.30)';
  ctx.fill();
  // Granite body
  const g = ctx.createRadialGradient(s.x - 5, s.y - 6, 3, s.x, s.y, STONE_R + 2);
  g.addColorStop(0, '#8d99a4');
  g.addColorStop(0.55, '#5d6a74');
  g.addColorStop(1, '#39434b');
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,38,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Running band + speckle
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R - 3.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(220,232,240,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 9; i++) {
    const a = speckle(s.id * 17 + i, 7) * Math.PI * 2;
    const r = 4 + speckle(s.id * 17 + i, 8) * (STONE_R - 6);
    ctx.fillStyle = 'rgba(230,238,244,0.5)';
    ctx.fillRect(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 1.8, 1.8);
  }
  // Handle: team-coloured grip on a stem, rotated by the stone's handle.
  const team = TEAMS[s.team];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle || 0);
  ctx.fillStyle = team.handleDark;
  rr(ctx, -3, -3, 6, 10, 3); ctx.fill();
  const hg = ctx.createLinearGradient(-11, -9, 11, -2);
  hg.addColorStop(0, team.glow); hg.addColorStop(0.45, team.handle); hg.addColorStop(1, team.handleDark);
  ctx.fillStyle = hg;
  rr(ctx, -11.5, -10, 23, 8.5, 4.2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  if (highlight) {
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(242,177,52,0.9)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawSweepers(ctx, state) {
  const s = state.activeStone;
  if (!s || !s.moving || !state.sweeping) return;
  const team = TEAMS[s.team];
  const wag = Math.sin(state.time * 22) * 7;
  for (const side of [-1, 1]) {
    const fx = s.x + side * 34;
    const fy = s.y + 16 + (side < 0 ? wag * 0.35 : -wag * 0.35);
    // legs in a skating stride
    ctx.strokeStyle = '#22303e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx, fy + 8); ctx.lineTo(fx - 6, fy + 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fx, fy + 8); ctx.lineTo(fx + 8, fy + 22); ctx.stroke();
    // body leaning over the brush
    ctx.strokeStyle = team.handle; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(fx, fy + 9); ctx.lineTo(fx - side * 5, fy - 9); ctx.stroke();
    // head
    ctx.beginPath(); ctx.arc(fx - side * 6, fy - 16, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b98f'; ctx.fill();
    ctx.beginPath(); ctx.arc(fx - side * 6, fy - 18, 7, Math.PI, Math.PI * 2);
    ctx.fillStyle = team.handleDark; ctx.fill();
    // broom shaft + brush head scrubbing ahead of the stone
    const bx = s.x + side * 13 + wag * side;
    const by = s.y - STONE_R - 7;
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(fx - side * 4, fy - 4); ctx.lineTo(bx, by); ctx.stroke();
    ctx.save();
    ctx.translate(bx, by); ctx.rotate(side * 0.5 + wag * 0.02);
    ctx.fillStyle = '#f2b134';
    rr(ctx, -13, -4.5, 26, 9, 3); ctx.fill();
    ctx.fillStyle = '#c73e3a';
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 5 - 1.4, 4, 2.8, 5);
    ctx.restore();
  }
  ctx.lineCap = 'butt';
}

function drawPreview(ctx, state) {
  if (state.phase !== 'aim' || state.turnTeam !== state.playerTeam) return;
  const power = state.charging ? state.aimPower : Math.max(state.aimPower, 18);
  const pts = previewPath(state.aimAngle, power, state.spinChoice);
  pts.forEach((p, i) => {
    const a = 0.75 - (i / Math.max(1, pts.length)) * 0.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(228,87,46,${a})`;
    ctx.fill();
  });
  // Stone waiting in the hack
  drawStone(ctx, { id: 999, team: state.playerTeam, x: SHEET.centerX, y: SHEET.hackY, angle: state.spinChoice * 0.5 }, true);
  // Aim arrow
  const ax = SHEET.centerX + Math.sin(state.aimAngle) * 64;
  const ay = SHEET.hackY - Math.cos(state.aimAngle) * 64;
  ctx.strokeStyle = 'rgba(228,87,46,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.centerX, SHEET.hackY - STONE_R - 4); ctx.lineTo(ax, ay); ctx.stroke();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawLeftPanel(ctx, state) {
  panel(ctx, 16, 16, 412, 688);
  text(ctx, 'EMBER ICE', 40, 52, 34, COLORS.ink, 'left', 800);
  text(ctx, 'C U R L I N G   C L A S H', 41, 82, 14, COLORS.gold, 'left', 700);
  // End / hammer / score — always on screen
  const endLabel = state.phase === 'title' ? `— / ${state.totalEnds}` :
    `${Math.min(state.end, state.totalEnds + (state.extraEnd ? 1 : 0))} / ${state.totalEnds}${state.extraEnd ? ' +extra' : ''}`;
  text(ctx, 'END', 40, 122, 13, COLORS.dim, 'left', 700);
  text(ctx, endLabel, 40, 150, 30, COLORS.ink, 'left', 800);
  text(ctx, 'HAMMER', 196, 122, 13, COLORS.dim, 'left', 700);
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillStyle = hammerTeam.handle;
  rr(ctx, 196, 136, 118, 30, 8); ctx.fill();
  text(ctx, `⚒ ${hammerTeam.name}`, 255, 152, 17, '#ffffff', 'center', 800);
  text(ctx, 'SCORE', 340, 122, 13, COLORS.dim, 'left', 700);
  text(ctx, `${state.totals[0]} – ${state.totals[1]}`, 340, 150, 30, COLORS.ink, 'left', 800);
  // Team rows with stone pips
  TEAMS.forEach((team, i) => {
    const y = 206 + i * 58;
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.arc(56, y, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, team.name + (i === state.playerTeam ? ' (you)' : ' (AI)'), 80, y - 8, 19, COLORS.ink, 'left', 750);
    const counting = scoreEnd(state);
    const note = counting.team === i && state.phase !== 'title'
      ? `counting ${counting.points}` : (state.turnTeam === i && state.phase === 'aim' ? 'to throw' : '');
    text(ctx, note, 80, y + 14, 13, counting.team === i ? COLORS.good : COLORS.dim, 'left', 650);
    text(ctx, String(state.totals[i]), 392, y, 34, COLORS.ink, 'right', 800);
    for (let k = 0; k < STONES_PER_END; k++) {
      const px = 196 + k * 19;
      ctx.beginPath(); ctx.arc(px, y + 13, 6.5, 0, Math.PI * 2);
      if (k < stonesLeft(state, i)) { ctx.fillStyle = team.handle; ctx.fill(); }
      else { ctx.strokeStyle = COLORS.faint; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
  });
  // Scoreboard grid
  const gy = 338;
  text(ctx, 'SCOREBOARD', 40, gy, 13, COLORS.dim, 'left', 700);
  const cols = Math.max(state.totalEnds, state.scores[0].length, 4);
  const cw = Math.min(34, 300 / cols);
  for (let e = 0; e < cols; e++) {
    const x = 104 + e * cw;
    text(ctx, String(e + 1), x + cw / 2, gy + 24, 12, COLORS.faint, 'center', 700);
    TEAMS.forEach((team, i) => {
      const v = state.scores[i][e];
      ctx.fillStyle = e === state.end - 1 && state.phase !== 'title' ? '#21344a' : '#101c28';
      rr(ctx, x + 1.5, gy + 38 + i * 34, cw - 3, 30, 5); ctx.fill();
      if (v !== undefined) text(ctx, String(v), x + cw / 2, gy + 54 + i * 34, 16, v > 0 ? COLORS.gold : COLORS.dim, 'center', 750);
    });
  }
  text(ctx, 'EMB', 40, gy + 54, 13, TEAMS[0].handle, 'left', 800);
  text(ctx, 'TEA', 40, gy + 88, 13, TEAMS[1].handle, 'left', 800);
  text(ctx, 'TOT', 104 + cols * cw + 8, gy + 24, 12, COLORS.faint, 'left', 700);
  TEAMS.forEach((team, i) =>
    text(ctx, String(state.totals[i]), 104 + cols * cw + 8, gy + 54 + i * 34, 17, COLORS.ink, 'left', 800));
  // Message / call line
  ctx.fillStyle = '#101c28';
  rr(ctx, 36, 478, 372, 64, 10); ctx.fill();
  wrapText(ctx, state.message || 'Welcome to the sheet.', 52, 500, 344, 17, COLORS.ink, 23);
  // Legend
  text(ctx, 'HOW A STONE SCORES', 40, 574, 13, COLORS.dim, 'left', 700);
  wrapText(ctx, 'Only one team scores each end: the side with the stone closest to the button counts every stone nearer than the opponent’s best. Hammer throws last.',
    40, 600, 368, 14.5, COLORS.dim, 20);
  text(ctx, state.muted ? 'M unmute' : 'M mute', 40, 678, 13, COLORS.faint, 'left', 600);
  text(ctx, 'H help · P pause · R restart', 404, 678, 13, COLORS.faint, 'right', 600);
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = `600 ${size}px ${FONT}`;
  const words = String(str).split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, ly, size, color, 'left', 600);
      line = word; ly += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, x, ly, size, color, 'left', 600);
  return ly;
}

function drawRightPanel(ctx, state) {
  panel(ctx, 852, 16, 412, 688);
  text(ctx, 'DELIVERY', 876, 52, 22, COLORS.ink, 'left', 800);
  const yourTurn = state.phase === 'aim' && state.turnTeam === state.playerTeam;
  text(ctx, state.phase === 'title' ? 'pick a match length →' :
    yourTurn ? 'your stone — aim, then hold & release' :
    state.phase === 'sliding' ? (state.sweeping ? 'SWEEP! SWEEP!' : 'stone away… hold to sweep') :
    state.phase === 'aim' ? 'Teal is lining up…' : 'end complete',
    876, 80, 15, yourTurn || state.sweeping ? COLORS.gold : COLORS.dim, 'left', 650);
  // Power meter
  const mx = 896, my = 118, mw = 56, mh = 330;
  text(ctx, 'POWER', mx + mw / 2, my - 16, 13, COLORS.dim, 'center', 700);
  ctx.fillStyle = '#101c28'; rr(ctx, mx, my, mw, mh, 10); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.stroke();
  const power = state.aimPower;
  const fillH = (power / 100) * (mh - 8);
  const pg = ctx.createLinearGradient(0, my + mh, 0, my);
  pg.addColorStop(0, '#57c785'); pg.addColorStop(0.55, '#f2b134'); pg.addColorStop(1, '#e4572e');
  ctx.fillStyle = pg;
  if (fillH > 4) { rr(ctx, mx + 4, my + mh - 4 - fillH, mw - 8, fillH, 7); ctx.fill(); }
  // Draw-weight marker
  const drawY = my + mh - 4 - (DRAW_POWER / 100) * (mh - 8);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(mx - 6, drawY); ctx.lineTo(mx + mw + 6, drawY); ctx.stroke();
  text(ctx, `draw ${DRAW_POWER}`, mx + mw + 14, drawY, 13, COLORS.ink, 'left', 700);
  text(ctx, 'takeout', mx + mw + 14, my + 26, 13, COLORS.dim, 'left', 600);
  text(ctx, 'guard', mx + mw + 14, my + mh - 52, 13, COLORS.dim, 'left', 600);
  text(ctx, String(Math.round(power)), mx + mw / 2, my + mh + 24, 26, COLORS.ink, 'center', 800);
  // Curl selector
  const cy = 520;
  text(ctx, 'CURL (Q / E)', 876, cy - 26, 13, COLORS.dim, 'left', 700);
  const options = [
    { v: -1, label: '⟲ left' }, { v: 0, label: 'straight' }, { v: 1, label: 'right ⟳' },
  ];
  options.forEach((opt, i) => {
    const x = 876 + i * 122;
    const active = state.spinChoice === opt.v;
    ctx.fillStyle = active ? TEAMS[0].handle : '#101c28';
    rr(ctx, x, cy - 8, 112, 40, 9); ctx.fill();
    ctx.strokeStyle = active ? TEAMS[0].glow : COLORS.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, opt.label, x + 56, cy + 13, 15, active ? '#ffffff' : COLORS.dim, 'center', 700);
  });
  // Sweep meter
  const sy = 586;
  text(ctx, 'SWEEP', 876, sy - 14, 13, COLORS.dim, 'left', 700);
  ctx.fillStyle = '#101c28'; rr(ctx, 876, sy, 364, 18, 8); ctx.fill();
  if (state.sweepEnergy > 0.02) {
    ctx.fillStyle = state.sweeping ? '#57c785' : '#3d7a5c';
    rr(ctx, 879, sy + 3, 358 * Math.min(1, state.sweepEnergy), 12, 6); ctx.fill();
  }
  text(ctx, 'hold mouse / Space while your stone slides', 876, sy + 36, 13.5, COLORS.dim, 'left', 600);
  // Controls summary
  text(ctx, 'Mouse aim · hold & release to throw', 876, 650, 14.5, COLORS.dim, 'left', 600);
  text(ctx, 'Arrows fine-tune · Q/E curl · Space sweep', 876, 674, 14.5, COLORS.dim, 'left', 600);
}

function overlay(ctx, title, lines, accent = COLORS.gold) {
  ctx.fillStyle = 'rgba(8,15,24,0.62)';
  ctx.fillRect(SHEET.left - 14, SHEET.top - 10, SHEET.width + 28, SHEET.bottom - SHEET.top + 20);
  const cx = SHEET.centerX;
  text(ctx, title, cx, 268, 40, accent, 'center', 800);
  lines.forEach((line, i) => {
    let size = i === 0 ? 19 : 16.5;
    ctx.font = `650 ${size}px ${FONT}`;
    while (ctx.measureText(line).width > SHEET.width - 24 && size > 11) {
      size -= 0.5;
      ctx.font = `650 ${size}px ${FONT}`;
    }
    text(ctx, line, cx, 316 + i * 30, size, i === 0 ? COLORS.ink : COLORS.dim, 'center', 650);
  });
}

export function render(ctx, state) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#12202f');
  bg.addColorStop(1, '#0a141f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawSheet(ctx, state);
  drawBrushTrail(ctx, state);
  drawPreview(ctx, state);
  for (const s of state.stones) if (!s.out) drawStone(ctx, s, s === state.activeStone);
  drawSweepers(ctx, state);
  drawLeftPanel(ctx, state);
  drawRightPanel(ctx, state);
  if (state.phase === 'title') {
    drawStone(ctx, { id: 998, team: state.playerTeam, x: SHEET.centerX, y: SHEET.hackY, angle: 0.5 }, true);
    overlay(ctx, 'EMBER ICE', [
      'You are Ember. Teal has first hammer.',
      'Press 1 for 4 ends · 2 for 8 ends · 3 for 10 ends',
      'or click the sheet to start an 8-end match.',
      'Aim with the mouse, Q/E for curl,',
      'hold and release to deliver, then sweep!',
    ]);
  } else if (state.phase === 'endDone') {
    overlay(ctx, `END ${state.scores[0].length} DONE`, [
      state.lastEndSummary,
      `Score: Ember ${state.totals[0]} – ${state.totals[1]} Teal`,
      state.extraEnd ? 'Press Space for the extra end.' : 'Press Space for the next end.',
    ], COLORS.ink);
  } else if (state.phase === 'matchDone') {
    const youWon = state.winner === state.playerTeam;
    overlay(ctx, youWon ? '🏆 EMBER WINS!' : 'TEAL TAKES IT', [
      `Final score: Ember ${state.totals[0]} – ${state.totals[1]} Teal`,
      youWon ? 'Shot stone after shot stone. The sheet is yours.' : 'A fine match — the rematch is one key away.',
      'Press R or click to play again.',
    ], youWon ? COLORS.gold : TEAMS[1].glow);
  }
  if (state.paused && state.phase !== 'title') {
    overlay(ctx, 'PAUSED', ['Press P to resume.'], COLORS.ink);
  }
  if (state.help) drawHelp(ctx);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(6,12,20,0.88)';
  rr(ctx, 290, 70, 700, 580, 18); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO PLAY', 640, 112, 30, COLORS.gold, 'center', 800);
  const rows = [
    ['Goal', 'Out-score Teal over the match. Each end, both sides throw 8 stones, alternating.'],
    ['Aim', 'Move the mouse (or ←/→) to set the line. The dotted preview fades part-way.'],
    ['Curl', 'Q = curl left, E = curl right, or click the curl buttons. Curl bites as the stone slows.'],
    ['Deliver', 'Hold mouse or Space: the power meter sweeps. Release to throw. White tick = draw weight.'],
    ['Sweep', 'While your stone slides, hold mouse/Space (or scrub the mouse) to sweep: less friction, straighter line, glossy brush trail.'],
    ['Shots', 'Draw into the house, guard in front of it, freeze on a stone, or take out Teal’s counter.'],
    ['Rules', 'Stones stopping short of the hog line or through the back are removed. Only one team scores per end. Hammer (last stone) passes to the team that did not score; a blank end keeps it. Tied match → extra end.'],
    ['Keys', 'Arrows fine aim/power · Space charge/sweep · P pause · H help · M mute · R restart · 1/2/3 match length on the title screen.'],
  ];
  let y = 158;
  for (const [k, v] of rows) {
    text(ctx, k, 330, y, 16, COLORS.gold, 'left', 800);
    y = wrapText(ctx, v, 430, y, 520, 15, COLORS.ink, 21) + 30;
  }
  text(ctx, 'Press H or Esc to close', 640, 618, 15, COLORS.dim, 'center', 650);
}
