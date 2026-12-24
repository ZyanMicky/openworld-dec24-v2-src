// HUD: compass, task card, vitals, inventory, minimap and the big parchment map.
import { WORLD_W, WORLD_H, LANDMARKS, TASKS, landmarkById, terrainAt, dist } from './world.js';
import { roundRect } from './render.js';

const MAP_TERRAIN = {
  deep: '#1d6f9e', shallow: '#57b8cf', sand: '#eed9a4', grass: '#7cb35e',
  jungle: '#2f7a45', ash: '#9a9184', lava: '#e4572e', snow: '#ffffff',
  rock: '#8b9096', mangrove: '#4d8f5f',
};

export function drawHud(ctx, state, w, h, time) {
  drawCompass(ctx, state, w);
  drawTaskCard(ctx, state, time);
  drawVitals(ctx, state, h);
  drawMinimap(ctx, state, w, h, time);
  if (state.toast && time < state.toast.until) drawToast(ctx, state, w, h);
  if (state.showInventory) drawInventory(ctx, state, w, h);
  if (state.showMap) drawBigMap(ctx, state, w, h, time);
  drawControlsHint(ctx, w, h);
}

function panel(ctx, x, y, w, h, fill = 'rgba(34,24,14,0.82)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,10,0.65)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}
function text(ctx, s, x, y, size = 16, color = '#fff8e6', align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function drawCompass(ctx, state, w) {
  const cx = w / 2; const y = 34;
  panel(ctx, cx - 230, 12, 460, 44, 'rgba(34,24,14,0.72)');
  const heading = state.heading; // radians, 0 = north
  const dirs = [['N', 0], ['NE', Math.PI / 4], ['E', Math.PI / 2], ['SE', 3 * Math.PI / 4],
    ['S', Math.PI], ['SW', -3 * Math.PI / 4], ['W', -Math.PI / 2], ['NW', -Math.PI / 4]];
  for (const [name, ang] of dirs) {
    let rel = ang - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    const x = cx + rel * 165;
    text(ctx, name, x, y, name.length === 1 ? 21 : 15, name === 'N' ? '#ffd60a' : '#fff8e6', 'center', true);
  }
  // Task target marker on the compass
  const task = TASKS[state.taskIndex];
  if (task) {
    const lm = landmarkById(task.target);
    const ang = Math.atan2(lm.x - state.player.x, -(lm.y - state.player.y));
    let rel = ang - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + Math.max(-215, Math.min(215, rel * 165));
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x - 8, 64); ctx.lineTo(x + 8, 64); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#fff8e6';
  ctx.beginPath(); ctx.moveTo(cx, 14); ctx.lineTo(cx - 6, 24); ctx.lineTo(cx + 6, 24); ctx.closePath(); ctx.fill();
}

function drawTaskCard(ctx, state, time) {
  const x = 18; const y = 18; const wdt = 372;
  const task = TASKS[state.taskIndex];
  panel(ctx, x, y, wdt, 132);
  text(ctx, '📜 TASK', x + 18, y + 26, 19, '#ffd60a', 'left', true);
  text(ctx, `${Math.min(state.taskIndex + 1, TASKS.length)} / ${TASKS.length}`, x + wdt - 18, y + 26, 16, '#ffe9a3', 'right', true);
  if (!task) {
    text(ctx, '🏆 Ember Chart complete!', x + 18, y + 62, 20, '#ffffff', 'left', true);
    text(ctx, 'Free-roam the Ashen Isles, chartmaker.', x + 18, y + 94, 15, '#e8dcc3');
    return;
  }
  const lm = landmarkById(task.target);
  const d = Math.round(dist(state.player.x, state.player.y, lm.x, lm.y) / 10);
  text(ctx, task.title, x + 18, y + 58, 18.5, '#ffffff', 'left', true);
  text(ctx, `${lm.icon} ${lm.name} · ${d} m · follow the gold route`, x + 18, y + 86, 15, '#ffe9a3');
  let progress = task.text;
  if (task.need === 'collect') progress = `Collected ${Math.min(state.taskCollect, task.count)} / ${task.count} · ${task.text}`;
  if (task.need === 'vehicle') progress = state.mounted ? `Riding ${state.mounted.name} ✓` : task.text;
  text(ctx, progress, x + 18, y + 112, 14, '#e8dcc3');
  // reward chip beside the TASK heading, clear of the progress line
  ctx.fillStyle = 'rgba(255,214,10,0.2)';
  roundRect(ctx, x + wdt - 196, y + 13, 88, 26, 8); ctx.fill();
  text(ctx, `🪙 +${task.reward}`, x + wdt - 152, y + 27, 15, '#ffd60a', 'center', true);
}

function bar(ctx, x, y, w, frac, color, labelText, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * Math.max(0, Math.min(1, frac))), 13, 6); ctx.fill();
  text(ctx, labelText, x + 9, y + 9.5, 12.5, '#ffffff', 'left', true);
  text(ctx, valueText, x + w - 9, y + 9.5, 12.5, '#ffffff', 'right', true);
}
function drawVitals(ctx, state, h) {
  const x = 18; const y = h - 128;
  panel(ctx, x, y, 300, 110);
  bar(ctx, x + 16, y + 14, 268, state.health / 100, '#e4572e', '❤️ HEALTH', `${Math.round(state.health)}`);
  bar(ctx, x + 16, y + 40, 268, state.stamina / 100, '#2ec4b6', '⚡ STAMINA', `${Math.round(state.stamina)}`);
  text(ctx, `🪙 ${state.coins} coins`, x + 16, y + 82, 17, '#ffd60a', 'left', true);
  text(ctx, `🎒 ${state.inventoryCount} treasures`, x + 158, y + 82, 16, '#fff8e6');
  const clock = state.clockLabel;
  text(ctx, `${state.night > 0.5 ? '🌙' : state.dusk > 0.3 ? '🌅' : '☀️'} ${clock} · ${state.weather}`, x + 16, y + 101, 13.5, '#e8dcc3');
}

function paintMapBase(ctx, x, y, w, h, parchment) {
  // Coarse terrain mosaic straight from terrainAt so the map matches the world.
  const cols = 64; const rows = 48;
  const cw = w / cols; const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = ((c + 0.5) / cols) * WORLD_W;
      const wy = ((r + 0.5) / rows) * WORLD_H;
      let col = MAP_TERRAIN[terrainAt(wx, wy)];
      if (parchment && (col === '#1d6f9e' || col === '#57b8cf')) col = '#b8d4d8';
      ctx.fillStyle = col;
      ctx.fillRect(x + c * cw, y + r * ch, cw + 1, ch + 1);
    }
  }
}
function mapPoint(x, y, w, h, wx, wy) {
  return { x: x + (wx / WORLD_W) * w, y: y + (wy / WORLD_H) * h };
}
function drawMapContents(ctx, state, x, y, w, h, labels, time) {
  // Gold route
  if (state.route && state.route.length > 1) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = labels ? 4 : 3;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -(time / 50) % 16;
    ctx.beginPath();
    const p0 = mapPoint(x, y, w, h, state.player.x, state.player.y);
    ctx.moveTo(p0.x, p0.y);
    for (const p of state.route) {
      const q = mapPoint(x, y, w, h, p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const task = TASKS[state.taskIndex];
  for (const lm of LANDMARKS) {
    const q = mapPoint(x, y, w, h, lm.x, lm.y);
    const isTarget = task && task.target === lm.id;
    ctx.fillStyle = isTarget ? '#ffd60a' : '#fff8e6';
    ctx.strokeStyle = '#5c4300'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(q.x, q.y, isTarget ? 8 : 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (labels) {
      ctx.font = `${isTarget ? 'bold ' : ''}14.5px Georgia, serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const labelText = `${lm.icon} ${lm.name}`;
      const tw = ctx.measureText(labelText).width;
      // Flip labels near the right edge so Coral Dock stays on the parchment.
      const flip = q.x + tw + 24 > x + w;
      const lx = flip ? q.x - tw - 21 : q.x + 9;
      ctx.fillStyle = 'rgba(255,248,230,0.88)';
      roundRect(ctx, lx, q.y - 11, tw + 12, 22, 6); ctx.fill();
      ctx.fillStyle = '#3d2b1f';
      ctx.fillText(labelText, lx + 6, q.y + 1);
    }
  }
  // Vehicles + collectibles (big map only)
  if (labels) {
    ctx.font = '15px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const v of state.vehicles) {
      const q = mapPoint(x, y, w, h, v.x, v.y);
      ctx.fillText(v.icon, q.x, q.y - 14);
    }
    ctx.fillStyle = 'rgba(255,170,40,0.9)';
    for (const c of state.collectibles) {
      if (c.taken) continue;
      const q = mapPoint(x, y, w, h, c.x, c.y);
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Player arrow
  const p = mapPoint(x, y, w, h, state.player.x, state.player.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#e4572e';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  if (state.waypoint) {
    const q = mapPoint(x, y, w, h, state.waypoint.x, state.waypoint.y);
    ctx.font = '20px serif'; ctx.textAlign = 'center';
    ctx.fillText('📍', q.x, q.y);
  }
}

function drawMinimap(ctx, state, w, h, time) {
  const mw = 300; const mh = 225;
  const x = w - mw - 18; const y = h - mh - 46;
  panel(ctx, x - 8, y - 34, mw + 16, mh + 42);
  text(ctx, '🗺️ ASHEN ISLES MAP', x + 4, y - 18, 15.5, '#ffd60a', 'left', true);
  text(ctx, 'M = big map', x + mw - 4, y - 18, 13, '#e8dcc3', 'right');
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  paintMapBase(ctx, x, y, mw, mh, false);
  drawMapContents(ctx, state, x, y, mw, mh, false, time);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,10,0.8)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, mw, mh, 10); ctx.stroke();
}

export function drawBigMap(ctx, state, w, h, time) {
  ctx.fillStyle = 'rgba(24,16,8,0.72)';
  ctx.fillRect(0, 0, w, h);
  const mw = Math.min(w - 140, (h - 176) * (WORLD_W / WORLD_H), 980); const mh = mw * (WORLD_H / WORLD_W);
  const x = (w - mw) / 2; const y = (h - mh) / 2 + 16;
  // Parchment
  ctx.fillStyle = '#f0deb4';
  roundRect(ctx, x - 26, y - 64, mw + 52, mh + 104, 18); ctx.fill();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 4;
  roundRect(ctx, x - 26, y - 64, mw + 52, mh + 104, 18); ctx.stroke();
  text(ctx, '🗺️  THE EMBER CHART — Ashen Isles', w / 2, y - 38, 27, '#5c3d16', 'center', true);
  text(ctx, '18 landmarks · gold route = current task · click to set a waypoint · M / Esc to close', w / 2, y + mh + 26, 16, '#5c3d16', 'center');
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  paintMapBase(ctx, x, y, mw, mh, true);
  drawMapContents(ctx, state, x, y, mw, mh, true, time);
  ctx.restore();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, mw, mh, 10); ctx.stroke();
  // Compass rose
  const rx = x + mw - 52; const ry = y + 52;
  ctx.save(); ctx.translate(rx, ry);
  ctx.fillStyle = 'rgba(255,248,230,0.9)';
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = i === 0 ? '#d1495b' : '#8a6a3b';
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(7, 0); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  text(ctx, 'N', rx, ry - 44, 17, '#5c3d16', 'center', true);
  state.bigMapRect = { x, y, w: mw, h: mh };
}

function drawInventory(ctx, state, w, h) {
  const bw = 430; const bh = 330;
  const x = (w - bw) / 2; const y = (h - bh) / 2;
  panel(ctx, x, y, bw, bh, 'rgba(34,24,14,0.94)');
  text(ctx, '🎒 CHARTMAKER\'S PACK', x + bw / 2, y + 36, 22, '#ffd60a', 'center', true);
  const rows = [
    ['🔶 Ember Shards', state.inventory.ember],
    ['🦪 Tide Pearls', state.inventory.pearl],
    ['⭐ Starfruit', state.inventory.starfruit],
    ['🪙 Relic Coins', state.inventory.coin],
    ['🪙 Coins', state.coins],
    ['📜 Tasks done', `${state.taskIndex} / ${TASKS.length}`],
    ['🗺️ Landmarks found', `${state.visited.size} / ${LANDMARKS.length}`],
  ];
  rows.forEach(([name, val], i) => {
    text(ctx, name, x + 44, y + 84 + i * 33, 18, '#fff8e6');
    text(ctx, String(val), x + bw - 44, y + 84 + i * 33, 18, '#ffd60a', 'right', true);
  });
  text(ctx, 'I / Esc to close', x + bw / 2, y + bh - 24, 14, '#e8dcc3', 'center');
}

function drawToast(ctx, state, w, h) {
  const msg = state.toast.text;
  ctx.font = 'bold 20px Georgia, serif';
  const tw = ctx.measureText(msg).width + 52;
  const x = (w - tw) / 2; const y = h - 108;
  panel(ctx, x, y, tw, 48, 'rgba(58,40,16,0.92)');
  text(ctx, msg, w / 2, y + 25, 20, '#ffe9a3', 'center', true);
}
function drawControlsHint(ctx, w, h) {
  text(ctx, 'WASD move · Shift sprint · E mount/talk · M map · I pack · wheel zoom · click waypoint',
    w / 2, h - 16, 14.5, 'rgba(255,248,230,0.92)', 'center');
}
