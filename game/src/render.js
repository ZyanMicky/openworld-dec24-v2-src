// Canvas rendering: terrain, sea, landmarks, people, mounts, weather, day/night.
import { WORLD_W, WORLD_H, LANDMARKS, ROADS, landmarkById, terrainAt, hash2, dist, VOLCANO } from './world.js';

export const TILE = 40;
const TERRAIN_COLORS = {
  deep: ['#14608c', '#175f8a', '#12618f'],
  shallow: ['#3fa7c4', '#45aabd', '#39a2bf'],
  sand: ['#eed9a4', '#e8d29b', '#f2dfae'],
  grass: ['#67a653', '#64a350', '#6aa957'],
  jungle: ['#2f7a45', '#2d7542', '#317f48'],
  ash: ['#8d8578', '#847c6f', '#968d7f'],
  lava: ['#e4572e', '#d94f26', '#f06a35'],
  snow: ['#f4f7f7', '#eaf1f2', '#ffffff'],
  rock: ['#7a7f85', '#6f747b', '#868b91'],
  mangrove: ['#4d8f5f', '#468355', '#559a69'],
};

export function drawWorld(ctx, state, view) {
  const { camX, camY, zoom, w, h, time } = view;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  drawTerrain(ctx, view);
  drawRoads(ctx);
  drawRoute(ctx, state, time);
  drawCollectibles(ctx, state, view, time);
  drawLandmarks(ctx, state, time);
  drawVehicles(ctx, state, time);
  drawNpcs(ctx, state, time);
  drawPlayer(ctx, state, time);
  drawParticles(ctx, state, time);
  ctx.restore();
  drawSkyOverlay(ctx, state, w, h, time);
  drawNightGlows(ctx, state, view, time);
}

// Lamp glows drawn after the night overlay so villages and the lighthouse
// beam stay luminous instead of being dimmed with the terrain.
function drawNightGlows(ctx, state, view, time) {
  if (state.night < 0.15) return;
  const toScreen = (x, y) => ({
    x: view.w / 2 + (x - view.camX) * view.zoom,
    y: view.h / 2 + (y - view.camY) * view.zoom,
  });
  for (const lm of LANDMARKS) {
    const p = toScreen(lm.x, lm.y);
    if (p.x < -160 || p.y < -160 || p.x > view.w + 160 || p.y > view.h + 160) continue;
    const r = (lm.kind === 'lighthouse' ? 150 : 105) * view.zoom;
    const grad = ctx.createRadialGradient(p.x, p.y - 20, 4, p.x, p.y - 20, r);
    grad.addColorStop(0, `rgba(255,214,120,${0.42 * state.night})`);
    grad.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(p.x, p.y - 20, r, 0, Math.PI * 2); ctx.fill();
  }
  // Lighthouse beam over the overlay, sweeping the western sea.
  const lh = LANDMARKS.find((l) => l.kind === 'lighthouse');
  const p = toScreen(lh.x, lh.y - 84);
  if (p.x > -420 && p.y > -200 && p.x < view.w + 200 && p.y < view.h + 200) {
    const a = Math.PI + Math.sin(time / 2400) * 0.55;
    const len = 380 * view.zoom;
    const grad = ctx.createLinearGradient(p.x, p.y, p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
    grad.addColorStop(0, `rgba(255,242,180,${0.65 * state.night})`);
    grad.addColorStop(1, 'rgba(255,242,180,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a - 0.10) * len, p.y + Math.sin(a - 0.10) * len);
    ctx.lineTo(p.x + Math.cos(a + 0.10) * len, p.y + Math.sin(a + 0.10) * len);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
  }
  // Player lantern.
  const pp = toScreen(state.player.x, state.player.y - 24);
  const grad = ctx.createRadialGradient(pp.x, pp.y, 4, pp.x, pp.y, 120 * view.zoom);
  grad.addColorStop(0, `rgba(255,220,150,${0.38 * state.night})`);
  grad.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(pp.x, pp.y, 120 * view.zoom, 0, Math.PI * 2); ctx.fill();
}

function visibleRange(view) {
  const hw = view.w / 2 / view.zoom + 80;
  const hh = view.h / 2 / view.zoom + 80;
  return { x0: view.camX - hw, x1: view.camX + hw, y0: view.camY - hh, y1: view.camY + hh };
}

function drawTerrain(ctx, view) {
  const r = visibleRange(view);
  const tx0 = Math.max(0, Math.floor(r.x0 / TILE));
  const ty0 = Math.max(0, Math.floor(r.y0 / TILE));
  const tx1 = Math.min(WORLD_W / TILE - 1, Math.ceil(r.x1 / TILE));
  const ty1 = Math.min(WORLD_H / TILE - 1, Math.ceil(r.y1 / TILE));
  // Sea beyond the world edge.
  ctx.fillStyle = '#14608c';
  ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const x = tx * TILE; const y = ty * TILE;
      const t = terrainAt(x + TILE / 2, y + TILE / 2);
      const shades = TERRAIN_COLORS[t];
      ctx.fillStyle = shades[Math.floor(hash2(tx, ty) * shades.length)];
      ctx.fillRect(x, y, TILE + 1, TILE + 1);
      decorateTile(ctx, t, x, y, tx, ty, view.time);
    }
  }
}

function decorateTile(ctx, t, x, y, tx, ty, time) {
  const h1 = hash2(tx * 3 + 1, ty * 5 + 2);
  const h2 = hash2(tx * 7 + 4, ty * 3 + 9);
  const cx = x + 8 + h1 * 24; const cy = y + 8 + h2 * 24;
  if (t === 'deep' || t === 'shallow') {
    if (h1 > 0.55) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      const wob = Math.sin(time / 700 + tx + ty) * 3;
      ctx.beginPath();
      ctx.arc(cx + wob, cy, 7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    return;
  }
  if (t === 'lava') {
    ctx.fillStyle = h1 > 0.5 ? '#ffd166' : '#ff8c42';
    ctx.beginPath(); ctx.arc(cx, cy, 3 + h2 * 5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (t === 'sand') {
    if (h1 > 0.82) drawPalm(ctx, cx, cy, 0.9 + h2 * 0.4);
    else if (h1 > 0.6) { ctx.fillStyle = 'rgba(180,140,80,0.5)'; ctx.fillRect(cx, cy, 5, 3); }
    return;
  }
  if (t === 'grass') {
    if (h1 > 0.86) drawTree(ctx, cx, cy, '#3e7d3a', 1);
    else if (h1 > 0.7) {
      ctx.fillStyle = h2 > 0.5 ? '#ffd166' : '#ff8fab';
      ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(40,90,40,0.45)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx - 3, cy - 4);
      ctx.moveTo(cx + 4, cy + 4); ctx.lineTo(cx + 6, cy - 3); ctx.stroke();
    }
    return;
  }
  if (t === 'jungle' || t === 'mangrove') {
    if (h1 > 0.45) drawTree(ctx, cx, cy, t === 'jungle' ? '#1f5c33' : '#2c6e49', 1.25);
    return;
  }
  if (t === 'ash') {
    if (h1 > 0.8) drawRock(ctx, cx, cy, '#5c564c');
    else if (h1 > 0.62) { ctx.fillStyle = 'rgba(60,55,48,0.35)'; ctx.beginPath(); ctx.ellipse(cx, cy, 8, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    return;
  }
  if (t === 'rock' || t === 'snow') {
    if (h1 > 0.55) drawRock(ctx, cx, cy, t === 'snow' ? '#c9d6da' : '#5f646b');
    if (t === 'snow' && h2 > 0.7) drawPine(ctx, cx, cy);
  }
}

export function drawTree(ctx, x, y, color, s = 1) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(x + 4, y + 10 * s, 13 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 2.5 * s, y, 5 * s, 12 * s);
  ctx.fillStyle = color;
  for (const [dx, dy, r] of [[0, -12, 15], [-11, -4, 11], [11, -4, 11], [0, -22, 11]]) {
    ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.arc(x - 5 * s, y - 18 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
}
function drawPalm(ctx, x, y, s = 1) {
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 12 * s);
  ctx.quadraticCurveTo(x + 4 * s, y, x + 9 * s, y - 12 * s); ctx.stroke();
  ctx.strokeStyle = '#2e8b57'; ctx.lineWidth = 3.4 * s;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(x + 9 * s, y - 12 * s);
    ctx.quadraticCurveTo(
      x + 9 * s + Math.cos(a) * 14 * s, y - 12 * s + Math.sin(a) * 8 * s - 5 * s,
      x + 9 * s + Math.cos(a) * 22 * s, y - 12 * s + Math.sin(a) * 13 * s + 4 * s);
    ctx.stroke();
  }
}
function drawPine(ctx, x, y) {
  ctx.fillStyle = '#5b4128'; ctx.fillRect(x - 2, y + 4, 4, 8);
  ctx.fillStyle = '#2d6a4f';
  for (let i = 0; i < 3; i++) {
    const wdt = 16 - i * 4; const yy = y + 6 - i * 9;
    ctx.beginPath(); ctx.moveTo(x - wdt / 2, yy); ctx.lineTo(x + wdt / 2, yy); ctx.lineTo(x, yy - 13); ctx.closePath(); ctx.fill();
  }
}
function drawRock(ctx, x, y, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 7, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 7); ctx.lineTo(x - 6, y - 6); ctx.lineTo(x + 2, y - 11);
  ctx.lineTo(x + 11, y - 3); ctx.lineTo(x + 12, y + 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 2, y - 11); ctx.lineTo(x + 4, y + 2); ctx.lineTo(x - 2, y + 2); ctx.closePath(); ctx.fill();
}

function drawRoads(ctx) {
  ctx.lineCap = 'round';
  for (const [a, b] of ROADS) {
    const A = landmarkById(a); const B = landmarkById(b);
    ctx.strokeStyle = 'rgba(214,178,110,0.42)';
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(A.x, A.y);
    const mx = (A.x + B.x) / 2 + (hash2(A.x, B.y) - 0.5) * 160;
    const my = (A.y + B.y) / 2 + (hash2(B.x, A.y) - 0.5) * 160;
    ctx.quadraticCurveTo(mx, my, B.x, B.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,214,150,0.42)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
}

export function drawRoute(ctx, state, time) {
  const route = state.route;
  if (!route || route.length < 2) return;
  ctx.save();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 6;
  ctx.setLineDash([16, 12]);
  ctx.lineDashOffset = -(time / 40) % 28;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(state.player.x, state.player.y);
  for (const p of route) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const end = route[route.length - 1];
  const pulse = 1 + Math.sin(time / 280) * 0.18;
  ctx.fillStyle = '#ffd60a';
  ctx.strokeStyle = '#7a5b00'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(end.x, end.y - 26, 13 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c4300';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', end.x, end.y - 25);
  ctx.strokeStyle = 'rgba(255,214,10,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(end.x, end.y, 30 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawCollectibles(ctx, state, view, time) {
  const r = visibleRange(view);
  for (const c of state.collectibles) {
    if (c.taken || c.x < r.x0 || c.x > r.x1 || c.y < r.y0 || c.y > r.y1) continue;
    const bob = Math.sin(time / 380 + c.id * 1.7) * 3;
    ctx.fillStyle = 'rgba(255,230,120,0.35)';
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 13, 0, Math.PI * 2); ctx.fill();
    ctx.font = '19px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.icon, c.x, c.y + bob);
  }
}

function label(ctx, text, x, y, size = 17, color = '#fff8e6') {
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(38,26,14,0.78)';
  roundRect(ctx, x - w / 2, y - size * 0.85, w, size * 1.7, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,10,0.75)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x - w / 2, y - size * 0.85, w, size * 1.7, 8);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 1);
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function house(ctx, x, y, wall, roof, s = 1) {
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath(); ctx.ellipse(x + 5, y + 22 * s, 34 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = wall;
  ctx.fillRect(x - 26 * s, y - 8 * s, 52 * s, 30 * s);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 33 * s, y - 8 * s); ctx.lineTo(x, y - 34 * s); ctx.lineTo(x + 33 * s, y - 8 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4a2f1b';
  ctx.fillRect(x - 6 * s, y + 4 * s, 12 * s, 18 * s);
  ctx.fillStyle = '#ffe9a3';
  ctx.fillRect(x - 20 * s, y + 2 * s, 9 * s, 9 * s);
  ctx.fillRect(x + 11 * s, y + 2 * s, 9 * s, 9 * s);
}

function drawLandmarks(ctx, state, time) {
  for (const lm of LANDMARKS) {
    const { x, y } = lm;
    ctx.save();
    switch (lm.kind) {
      case 'lighthouse': {
        ctx.fillStyle = '#f4f1de'; ctx.fillRect(x - 13, y - 74, 26, 86);
        ctx.fillStyle = '#d1495b';
        ctx.fillRect(x - 13, y - 58, 26, 13); ctx.fillRect(x - 13, y - 30, 26, 13);
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath(); ctx.arc(x, y - 84, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#333'; ctx.beginPath();
        ctx.moveTo(x - 15, y - 92); ctx.lineTo(x, y - 108); ctx.lineTo(x + 15, y - 92); ctx.closePath(); ctx.fill();
        if (state.night > 0.25) {
          // Beam sweeps the western sea so it reads in night screenshots.
          const a = Math.PI + Math.sin(time / 2400) * 0.55;
          const grad = ctx.createLinearGradient(x, y - 84, x + Math.cos(a) * 340, y - 84 + Math.sin(a) * 340);
          grad.addColorStop(0, 'rgba(255,240,170,0.55)');
          grad.addColorStop(1, 'rgba(255,240,170,0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.moveTo(x, y - 84);
          ctx.lineTo(x + Math.cos(a - 0.09) * 340, y - 84 + Math.sin(a - 0.09) * 340);
          ctx.lineTo(x + Math.cos(a + 0.09) * 340, y - 84 + Math.sin(a + 0.09) * 340);
          ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'port': case 'dock': {
        house(ctx, x - 46, y, '#f2e3c6', '#b5651d');
        house(ctx, x + 48, y - 6, '#e8d8b8', '#8c4a2f', 0.9);
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(x - 70, y + 34, 150, 12);
        for (let i = 0; i < 6; i++) ctx.fillRect(x - 64 + i * 28, y + 34, 6, 26);
        ctx.strokeStyle = '#5b4128'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x + 20, y + 40); ctx.lineTo(x + 20, y - 46); ctx.stroke();
        ctx.fillStyle = '#fff8e6';
        ctx.beginPath(); ctx.moveTo(x + 20, y - 46); ctx.lineTo(x + 20, y + 6); ctx.lineTo(x + 56, y + 6); ctx.closePath(); ctx.fill();
        break;
      }
      case 'market': {
        for (const [dx, dy, c] of [[-58, 0, '#d1495b'], [0, -18, '#f2c14e'], [58, 2, '#2ec4b6'], [-28, 34, '#9b5de5'], [34, 36, '#e4572e']]) {
          ctx.fillStyle = '#8a6a3b'; ctx.fillRect(x + dx - 24, y + dy + 8, 48, 18);
          ctx.fillStyle = c;
          ctx.beginPath(); ctx.moveTo(x + dx - 30, y + dy + 10); ctx.lineTo(x + dx, y + dy - 20); ctx.lineTo(x + dx + 30, y + dy + 10); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff3d6';
          for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + dx - 15 + i * 10, y + dy + 17, 4, 0, Math.PI * 2); ctx.fill(); }
        }
        break;
      }
      case 'village': {
        house(ctx, x - 62, y - 4, '#f6ead2', '#a44a3f');
        house(ctx, x + 4, y - 22, '#efe0c0', '#7f5539', 1.1);
        house(ctx, x + 66, y + 2, '#f2e3c6', '#bc6c25', 0.95);
        house(ctx, x - 6, y + 38, '#e9dcc3', '#606c38', 0.85);
        break;
      }
      case 'gate': {
        ctx.fillStyle = '#1d1a24';
        ctx.fillRect(x - 52, y - 66, 20, 88); ctx.fillRect(x + 32, y - 66, 20, 88);
        ctx.fillRect(x - 58, y - 84, 116, 22);
        ctx.fillStyle = 'rgba(160,120,255,0.65)';
        ctx.fillRect(x - 30, y - 60, 60, 82);
        ctx.fillStyle = '#c77dff';
        ctx.beginPath(); ctx.arc(x, y - 73, 9, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'falls': case 'springs': {
        ctx.fillStyle = lm.kind === 'falls' ? '#e4572e' : '#f2c14e';
        ctx.beginPath(); ctx.ellipse(x, y + 16, 62, 30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lm.kind === 'falls' ? '#ffd166' : '#ffe9a3';
        ctx.beginPath(); ctx.ellipse(x, y + 12, 40, 19, 0, 0, Math.PI * 2); ctx.fill();
        if (lm.kind === 'falls') {
          ctx.fillStyle = '#f06a35'; ctx.fillRect(x - 13, y - 76, 26, 88);
          ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 6, y - 76, 8, 88);
          drawRock(ctx, x - 46, y - 40, '#4a4238'); drawRock(ctx, x + 46, y - 40, '#4a4238');
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
          for (let i = 0; i < 3; i++) {
            const sx = x - 26 + i * 26;
            ctx.beginPath(); ctx.moveTo(sx, y - 2);
            ctx.quadraticCurveTo(sx + 8, y - 26, sx, y - 46 - Math.sin(time / 500 + i) * 5); ctx.stroke();
          }
        }
        break;
      }
      case 'ruin': {
        ctx.fillStyle = '#9a958a';
        for (const dx of [-56, -19, 19, 56]) ctx.fillRect(x + dx - 9, y - 52, 18, 74);
        ctx.fillRect(x - 74, y - 70, 148, 18);
        ctx.fillStyle = '#7d786d';
        ctx.beginPath(); ctx.arc(x, y + 2, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2f7a45';
        ctx.beginPath(); ctx.arc(x - 60, y - 62, 20, 0, Math.PI * 2); ctx.arc(x + 62, y - 58, 17, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3d3a33';
        ctx.beginPath(); ctx.arc(x - 9, y - 4, 4, 0, Math.PI * 2); ctx.arc(x + 9, y - 4, 4, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'bridge': {
        ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 13;
        ctx.beginPath(); ctx.moveTo(x - 96, y + 22); ctx.quadraticCurveTo(x, y - 34, x + 96, y + 22); ctx.stroke();
        ctx.strokeStyle = '#a97c50'; ctx.lineWidth = 3;
        for (let i = 0; i <= 8; i++) {
          const t = i / 8; const bx = x - 96 + t * 192;
          const by = (1 - t) * (1 - t) * (y + 22) + 2 * (1 - t) * t * (y - 34) + t * t * (y + 22);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 22); ctx.stroke();
        }
        ctx.strokeStyle = '#5b4128'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(x - 96, y); ctx.quadraticCurveTo(x, y - 56, x + 96, y); ctx.stroke();
        break;
      }
      case 'cove': case 'shrine': case 'maze': {
        if (lm.kind === 'shrine') {
          ctx.fillStyle = '#588157';
          ctx.beginPath(); ctx.ellipse(x, y + 8, 52, 34, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#3a5a40';
          ctx.beginPath(); ctx.ellipse(x, y + 2, 38, 25, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#81b29a';
          ctx.beginPath(); ctx.arc(x + 58, y - 6, 15, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x + 64, y - 10, 3, 0, Math.PI * 2); ctx.fill();
        } else if (lm.kind === 'cove') {
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            ctx.font = '26px serif'; ctx.textAlign = 'center';
            ctx.fillText('🐚', x + Math.cos(a) * 52, y + Math.sin(a) * 30);
          }
          drawPalm(ctx, x - 66, y - 8, 1.15); drawPalm(ctx, x + 70, y + 4, 1);
        } else {
          for (let i = 0; i < 6; i++) drawTree(ctx, x - 70 + i * 28, y + (i % 2 ? 18 : -14), '#2c6e49', 1.3);
        }
        break;
      }
      case 'windmill': {
        ctx.fillStyle = '#e9dcc3';
        ctx.beginPath(); ctx.moveTo(x - 24, y + 34); ctx.lineTo(x - 13, y - 52); ctx.lineTo(x + 13, y - 52); ctx.lineTo(x + 24, y + 34); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a44a3f';
        ctx.beginPath(); ctx.moveTo(x - 18, y - 52); ctx.lineTo(x, y - 74); ctx.lineTo(x + 18, y - 52); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(x, y - 46); ctx.rotate(time / 1600);
        ctx.fillStyle = 'rgba(255,248,230,0.95)';
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(4, -7, 52, 14); }
        ctx.restore();
        ctx.fillStyle = '#4a2f1b'; ctx.beginPath(); ctx.arc(x, y - 46, 6, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'summit': {
        ctx.fillStyle = '#8b949c';
        ctx.beginPath(); ctx.moveTo(x - 96, y + 44); ctx.lineTo(x, y - 96); ctx.lineTo(x + 96, y + 44); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(x - 34, y - 46); ctx.lineTo(x, y - 96); ctx.lineTo(x + 34, y - 46);
        ctx.lineTo(x + 16, y - 56); ctx.lineTo(x, y - 44); ctx.lineTo(x - 16, y - 56); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x, y - 96); ctx.lineTo(x, y - 128); ctx.stroke();
        ctx.fillStyle = '#e4572e';
        ctx.beginPath(); ctx.moveTo(x, y - 128); ctx.lineTo(x + 34, y - 118); ctx.lineTo(x, y - 108); ctx.closePath(); ctx.fill();
        break;
      }
      case 'cave': {
        ctx.fillStyle = '#3d3654';
        ctx.beginPath(); ctx.ellipse(x, y + 6, 64, 48, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#17131f';
        ctx.beginPath(); ctx.ellipse(x, y + 10, 36, 34, 0, Math.PI, 0); ctx.fill();
        for (const [dx, dy, s] of [[-52, 14, 1], [48, 10, 1.2], [-30, -22, 0.8], [34, -28, 0.9]]) {
          ctx.fillStyle = '#c77dff';
          ctx.beginPath();
          ctx.moveTo(x + dx - 9 * s, y + dy + 16 * s); ctx.lineTo(x + dx, y + dy - 22 * s); ctx.lineTo(x + dx + 9 * s, y + dy + 16 * s);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 22 * s); ctx.lineTo(x + dx + 9 * s, y + dy + 16 * s); ctx.lineTo(x + dx + 2 * s, y + dy + 16 * s); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'observatory': {
        house(ctx, x - 20, y + 14, '#e9dcc3', '#30638e', 1.15);
        ctx.fillStyle = '#9db4c8';
        ctx.beginPath(); ctx.arc(x + 34, y - 26, 30, Math.PI, 0); ctx.fill();
        ctx.fillRect(x + 4, y - 26, 60, 10);
        ctx.save(); ctx.translate(x + 40, y - 40); ctx.rotate(-0.6);
        ctx.fillStyle = '#c9a227'; ctx.fillRect(0, -6, 64, 12);
        ctx.fillStyle = '#8a6d1a'; ctx.fillRect(54, -8, 12, 16);
        ctx.restore();
        break;
      }
      case 'bell': {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.ellipse(x, y + 20, 58, 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c9a227';
        ctx.beginPath();
        ctx.moveTo(x - 26, y + 22); ctx.quadraticCurveTo(x - 24, y - 26, x, y - 34);
        ctx.quadraticCurveTo(x + 24, y - 26, x + 26, y + 22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#8a6d1a'; ctx.fillRect(x - 30, y + 20, 60, 9);
        ctx.beginPath(); ctx.arc(x, y - 40, 8, 0, Math.PI * 2); ctx.fill();
        break;
      }
      default: house(ctx, x, y, '#f2e3c6', '#a44a3f');
    }
    ctx.restore();
    label(ctx, `${lm.icon} ${lm.name}`, x, y - 96, 16);
  }
}

export function drawVehicleShape(ctx, v, x, y, dir, time, mounted) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.16, 1.16);
  const bob = Math.sin(time / 420 + x * 0.01) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(0, 18, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(dir >= 0 ? 1 : -1, 1);
  if (v.kind === 'boat') {
    ctx.translate(0, bob * 0.6);
    ctx.fillStyle = '#8c4a2f';
    ctx.beginPath(); ctx.moveTo(-36, 6); ctx.lineTo(38, 6); ctx.lineTo(26, 22); ctx.lineTo(-24, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5651d'; ctx.fillRect(-36, 0, 74, 8);
    ctx.strokeStyle = '#5b4128'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -52); ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.moveTo(2, -50); ctx.lineTo(2, -4); ctx.lineTo(34, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(20, -46); ctx.lineTo(0, -40); ctx.closePath(); ctx.fill();
  } else if (v.kind === 'cart') {
    ctx.fillStyle = '#bc6c25'; ctx.fillRect(-30, -12, 58, 22);
    ctx.fillStyle = '#e9c46a'; ctx.fillRect(-30, -24, 58, 13);
    ctx.fillStyle = '#333';
    for (const dx of [-19, 19]) { ctx.beginPath(); ctx.arc(dx, 14, 11, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ddd';
    for (const dx of [-19, 19]) { ctx.beginPath(); ctx.arc(dx, 14, 4.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#5b4128'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(28, 2); ctx.lineTo(48, -6); ctx.stroke();
  } else if (v.kind === 'strider') {
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const dx of [-20, -6, 10, 24]) {
      const lift = mounted ? Math.sin(time / 160 + dx) * 5 : 0;
      ctx.beginPath(); ctx.moveTo(dx, 0); ctx.lineTo(dx - 6, 26 - lift); ctx.stroke();
    }
    ctx.fillStyle = '#6a994e';
    ctx.beginPath(); ctx.ellipse(0, -10, 34, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#386641';
    ctx.beginPath(); ctx.ellipse(-4, -16, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6a994e';
    ctx.beginPath(); ctx.arc(38, -22, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(42, -25, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bc6c25'; ctx.fillRect(-14, -30, 28, 10);
  } else if (v.kind === 'turtle') {
    ctx.translate(0, bob * 0.5);
    ctx.fillStyle = '#81b29a';
    for (const [dx, dy] of [[-26, 12], [26, 12], [-30, -8], [30, -8]]) {
      ctx.beginPath(); ctx.ellipse(dx, dy, 13, 7, dx > 0 ? 0.5 : -0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#588157';
    ctx.beginPath(); ctx.ellipse(0, 0, 38, 27, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a5a40';
    ctx.beginPath(); ctx.ellipse(0, -3, 28, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -3, 16, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#81b29a';
    ctx.beginPath(); ctx.arc(46, -8, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(50, -11, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (v.kind === 'ram') {
    ctx.fillStyle = '#e9e4d8';
    ctx.beginPath(); ctx.ellipse(0, -8, 32, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8d0bf';
    for (const [dx, dy] of [[-18, -20], [0, -26], [18, -20], [-8, -12], [12, -12]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 11, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#5b4128'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const dx of [-20, -8, 12, 24]) { ctx.beginPath(); ctx.moveTo(dx, 6); ctx.lineTo(dx, 24); ctx.stroke(); }
    ctx.fillStyle = '#cbbfa5';
    ctx.beginPath(); ctx.arc(38, -16, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(34, -22, 10, Math.PI * 0.4, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(42, -18, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a44a3f'; ctx.fillRect(-13, -30, 26, 9);
  } else if (v.kind === 'kite') {
    ctx.translate(0, -46 + bob * 2);
    ctx.fillStyle = '#ff70a6';
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(40, 0); ctx.lineTo(0, 38); ctx.lineTo(-40, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(40, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath(); ctx.moveTo(0, 38); ctx.lineTo(-40, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 38);
    ctx.quadraticCurveTo(14, 58, -6, 76); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(6 - i * 5, 52 + i * 11, 4, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

function drawVehicles(ctx, state, time) {
  for (const v of state.vehicles) {
    if (state.mounted === v) continue;
    drawVehicleShape(ctx, v, v.x, v.y, 1, time, false);
    label(ctx, `${v.icon} ${v.name}`, v.x, v.y - 62, 14, '#ffe9a3');
  }
}

export function drawPerson(ctx, x, y, color, dir, walkPhase, isPlayer = false) {
  const bob = Math.abs(Math.sin(walkPhase)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 20, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(dir >= 0 ? 1 : -1, 1);
  const swing = Math.sin(walkPhase) * 7;
  ctx.strokeStyle = '#3d2b1f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(-4 + swing * 0.6, 20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(4 - swing * 0.6, 20); ctx.stroke();
  // Cloak / tunic
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-11, 12); ctx.quadraticCurveTo(-13, -12, 0, -14);
  ctx.quadraticCurveTo(13, -12, 11, 12); ctx.quadraticCurveTo(0, 17, -11, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(13, -12, 11, 12); ctx.quadraticCurveTo(4, 15, 0, 14); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(-14, 4 + swing * 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(14, 4 - swing * 0.5); ctx.stroke();
  // Head + hat
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(0, -22, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = isPlayer ? '#e4572e' : '#6b4a2b';
  ctx.beginPath(); ctx.ellipse(0, -28, 15, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -29, 8.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(3.4, -22, 1.7, 0, Math.PI * 2); ctx.fill();
  if (isPlayer) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(0, -4, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-18, -30); ctx.stroke();
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath(); ctx.arc(-18, -33, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawNpcs(ctx, state, time) {
  let nearest = null; let nd = 1e9;
  for (const npc of state.npcs) {
    const d = dist(npc.x, npc.y, state.player.x, state.player.y);
    if (d < nd) { nd = d; nearest = npc; }
  }
  for (const npc of state.npcs) {
    drawPerson(ctx, npc.x, npc.y, npc.color, npc.dir, npc.phase);
    label(ctx, npc.name, npc.x, npc.y - 52, 12.5, '#ffffff');
  }
  if (nearest && nd < 340) speechBubble(ctx, nearest);
}
export function speechBubble(ctx, npc) {
  const text = npc.line;
  ctx.font = '15px Georgia, serif';
  const w = Math.min(330, ctx.measureText(text).width + 28);
  const x = npc.x; const y = npc.y - 104;
  ctx.fillStyle = 'rgba(255,250,238,0.96)';
  roundRect(ctx, x - w / 2, y - 24, w, 44, 12); ctx.fill();
  ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 2;
  roundRect(ctx, x - w / 2, y - 24, w, 44, 12); ctx.stroke();
  ctx.fillStyle = 'rgba(255,250,238,0.96)';
  ctx.beginPath(); ctx.moveTo(x - 8, y + 19); ctx.lineTo(x + 8, y + 19); ctx.lineTo(x, y + 34); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d2b1f';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 1, w - 18);
}

function drawPlayer(ctx, state, time) {
  const p = state.player;
  if (state.mounted) {
    drawVehicleShape(ctx, state.mounted, p.x, p.y, p.dir, time, true);
    const lift = state.mounted.kind === 'kite' ? -86 : state.mounted.kind === 'boat' || state.mounted.kind === 'turtle' ? -26 : -34;
    drawPerson(ctx, p.x, p.y + lift, '#30638e', p.dir, 0, true);
    label(ctx, `${state.mounted.icon} ${state.mounted.name}`, p.x, p.y + lift - 58, 14, '#ffe9a3');
  } else {
    drawPerson(ctx, p.x, p.y, '#30638e', p.dir, p.phase, true);
  }
  label(ctx, '🧭 You · Chartmaker', p.x, p.y - (state.mounted ? 118 : 58), 13.5, '#ffd60a');
}

function drawParticles(ctx, state, time) {
  for (const pt of state.particles) {
    const age = (time - pt.born) / pt.life;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x + pt.vx * age * 60, pt.y + pt.vy * age * 60 - age * 34, pt.r * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Volcano smoke
  for (let i = 0; i < 7; i++) {
    const t = ((time / 2600) + i / 7) % 1;
    ctx.fillStyle = `rgba(90,85,80,${0.34 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(VOLCANO.x + t * 90 + Math.sin(t * 9 + i) * 14, VOLCANO.y - 60 - t * 190, 22 + t * 46, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkyOverlay(ctx, state, w, h, time) {
  const night = state.night;
  if (night > 0.02) {
    ctx.fillStyle = `rgba(16,22,58,${night * 0.52})`;
    ctx.fillRect(0, 0, w, h);
    // Stars
    ctx.fillStyle = `rgba(255,255,240,${night * 0.9})`;
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 77) * w; const sy = hash2(i, 131) * h * 0.7;
      const tw = 0.6 + 0.4 * Math.sin(time / 600 + i * 2.3);
      ctx.globalAlpha = night * tw;
      ctx.fillRect(sx, sy, 2.2, 2.2);
    }
    ctx.globalAlpha = 1;
    // Moon
    ctx.fillStyle = '#f6f1d3';
    ctx.beginPath(); ctx.arc(w - 120, 92, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(16,22,58,${0.25 + night * 0.6})`;
    ctx.beginPath(); ctx.arc(w - 108, 84, 23, 0, Math.PI * 2); ctx.fill();
  } else if (state.dusk > 0.02) {
    ctx.fillStyle = `rgba(255,122,60,${state.dusk * 0.20})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,190,90,0.9)';
    ctx.beginPath(); ctx.arc(w - 150, 130, 34, 0, Math.PI * 2); ctx.fill();
  }
  // Weather: rain or ashfall streaks
  if (state.weather !== 'clear') {
    ctx.strokeStyle = state.weather === 'rain' ? 'rgba(180,215,255,0.55)' : 'rgba(230,225,215,0.6)';
    ctx.lineWidth = state.weather === 'rain' ? 1.8 : 2.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const speed = state.weather === 'rain' ? 0.55 : 0.16;
      const sx = (hash2(i, 41) * (w + 200) + time * speed * 0.22) % (w + 200) - 100;
      const sy = (hash2(i, 97) * h + time * speed) % h;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - (state.weather === 'rain' ? 5 : 9), sy + (state.weather === 'rain' ? 15 : 6));
    }
    ctx.stroke();
  }
  // Vignette
  const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(20,12,4,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}
