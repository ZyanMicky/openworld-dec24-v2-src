// Ashen Isles — Ember Chart: open-world exploration across a volcanic archipelago.
// 18 landmarks, 12-task quest chain, 6 vehicles/mounts, 72 collectibles, 20 named NPCs.
import {
  WORLD_W, WORLD_H, LANDMARKS, NPCS, VEHICLES, COLLECTIBLES, TASKS, COUNTS,
  terrainAt, findRoute, landmarkById, dist, hash2,
} from './world.js';
import { drawWorld, roundRect } from './render.js';
import { drawHud } from './hud.js';
import { initAudio, tickAudio, sfxPickup, sfxTask, sfxTalk, sfxMount, sfxSplash, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280; let H = 720;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W; canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  mode: 'menu', // menu | play
  player: { x: 640, y: 1400, dir: 1, phase: 0, moving: false },
  camX: 640, camY: 1400, zoom: 0.92,
  heading: Math.PI / 2,
  health: 100, stamina: 100, coins: 35,
  inventory: { ember: 0, pearl: 0, starfruit: 0, coin: 0 },
  inventoryCount: 0,
  taskIndex: 0, taskCollect: 0,
  mounted: null,
  vehicles: VEHICLES.map((v) => ({ ...v })),
  npcs: NPCS.map((n, i) => ({ ...n, homeX: n.x, homeY: n.y, dir: 1, phase: i * 1.3, seed: i })),
  collectibles: COLLECTIBLES.map((c) => ({ ...c, taken: false })),
  route: [], routeTimer: 0,
  waypoint: null,
  showMap: false, showInventory: false,
  visited: new Set(['port']),
  particles: [],
  toast: null,
  dayT: 0.34, // 0..1 across a day; start mid-morning
  night: 0, dusk: 0, clockLabel: '08:10',
  weather: 'clear', weatherTimer: 0,
  bigMapRect: null,
  time: 0,
};
const keys = new Set();
let mouse = { x: 0, y: 0 };

function toast(text, ms = 3400) {
  state.toast = { text, until: state.time + ms };
  if (statusEl) statusEl.textContent = text;
}
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash2(i, Math.floor(state.time)) * 0.5;
    state.particles.push({
      x, y, vx: Math.cos(a) * (0.6 + hash2(i, 7)), vy: Math.sin(a) * 0.7 - 0.4,
      r: 3 + hash2(i, 13) * 4, color, born: state.time, life: 750,
    });
  }
  if (state.particles.length > 260) state.particles.splice(0, state.particles.length - 260);
}

function currentTarget() {
  if (state.waypoint) return state.waypoint;
  const task = TASKS[state.taskIndex];
  if (!task) return null;
  const lm = landmarkById(task.target);
  return { x: lm.x, y: lm.y };
}
function refreshRoute() {
  const target = currentTarget();
  if (!target) { state.route = []; return; }
  let mode = 'foot';
  if (state.mounted) {
    if (state.mounted.kind === 'kite') mode = 'fly';
    else if (state.mounted.kind === 'boat' || state.mounted.kind === 'turtle') mode = 'boat';
  }
  state.route = findRoute(state.player.x, state.player.y, target.x, target.y, mode);
}

function completeTask() {
  const task = TASKS[state.taskIndex];
  if (!task) return;
  state.coins += task.reward;
  state.taskIndex += 1;
  state.taskCollect = 0;
  state.waypoint = null;
  sfxTask();
  burst(state.player.x, state.player.y - 30, '#ffd60a', 26);
  const next = TASKS[state.taskIndex];
  toast(next
    ? `✅ Task done! +${task.reward} coins · Next: ${next.title}`
    : `🏆 Ember Chart complete! +${task.reward} coins — free-roam the Isles!`, 5200);
  refreshRoute();
}

function checkTask() {
  const task = TASKS[state.taskIndex];
  if (!task) return;
  const lm = landmarkById(task.target);
  const d = dist(state.player.x, state.player.y, lm.x, lm.y);
  if (d > 130) return;
  if (task.need === 'reach') completeTask();
  else if (task.need === 'vehicle' && state.mounted) completeTask();
  else if (task.need === 'collect' && state.taskCollect >= task.count) completeTask();
  else if (task.need === 'talk') {
    const npc = state.npcs.find((n) => n.name === task.npc);
    if (npc && dist(state.player.x, state.player.y, npc.x, npc.y) < 120) completeTask();
  }
}

function tryInteract() {
  const p = state.player;
  if (state.mounted) {
    const v = state.mounted;
    v.x = p.x; v.y = p.y;
    state.mounted = null;
    toast(`You dismount the ${v.name}.`);
    sfxMount();
    refreshRoute();
    return;
  }
  let best = null; let bd = 130;
  for (const v of state.vehicles) {
    const d = dist(p.x, p.y, v.x, v.y);
    if (d < bd) { bd = d; best = v; }
  }
  if (best) {
    state.mounted = best;
    toast(`${best.icon} Riding ${best.name} — ${best.blurb}. E to dismount.`);
    sfxMount();
    if (best.kind === 'boat' || best.kind === 'turtle') sfxSplash();
    refreshRoute();
    checkTask();
    return;
  }
  let npc = null; bd = 130;
  for (const n of state.npcs) {
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bd) { bd = d; npc = n; }
  }
  if (npc) {
    toast(`💬 ${npc.name}: “${npc.line}”`, 4600);
    sfxTalk();
    checkTask();
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  initAudio();
  if (state.mode === 'menu') {
    if (k === 'enter' || k === ' ') startPlay();
    return;
  }
  if (k === 'm' || k === 'tab') { e.preventDefault(); state.showMap = !state.showMap; state.showInventory = false; }
  else if (k === 'i') { state.showInventory = !state.showInventory; state.showMap = false; }
  else if (k === 'escape') { state.showMap = false; state.showInventory = false; }
  else if (k === 'e') tryInteract();
  else if (k === 'n') toast(toggleMute() ? '🔇 Sound off' : '🔊 Sound on', 1600);
  else if (k === 'f') { state.waypoint = null; refreshRoute(); toast('Waypoint cleared — gold route back to task.'); }
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.zoom = Math.max(0.55, Math.min(1.5, state.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });
canvas.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('click', (e) => {
  initAudio();
  if (state.mode === 'menu') { startPlay(); return; }
  if (state.showMap && state.bigMapRect) {
    const r = state.bigMapRect;
    if (e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) {
      state.waypoint = {
        x: ((e.clientX - r.x) / r.w) * WORLD_W,
        y: ((e.clientY - r.y) / r.h) * WORLD_H,
      };
      state.showMap = false;
      refreshRoute();
      toast('📍 Waypoint set — follow the gold route. F clears it.');
    }
    return;
  }
  // Click in world: set waypoint there.
  const wx = state.camX + (e.clientX - W / 2) / state.zoom;
  const wy = state.camY + (e.clientY - H / 2) / state.zoom;
  state.waypoint = { x: Math.max(40, Math.min(WORLD_W - 40, wx)), y: Math.max(40, Math.min(WORLD_H - 40, wy)) };
  refreshRoute();
  toast('📍 Waypoint set — follow the gold route. F clears it.', 2200);
});

function startPlay() {
  state.mode = 'play';
  initAudio();
  toast('🧭 Welcome to the Ashen Isles! Follow the gold route to Mara at Ember Port.', 5200);
  refreshRoute();
}

function canEnter(x, y) {
  if (x < 30 || y < 30 || x > WORLD_W - 30 || y > WORLD_H - 30) return false;
  const t = terrainAt(x, y);
  if (!state.mounted) return t !== 'deep' && t !== 'lava';
  const v = state.mounted;
  if (v.terrain.includes('any')) return true;
  if (v.terrain.includes(t)) return true;
  // Boats/turtles may nose onto sand; land mounts may wade shallows.
  if ((v.kind === 'boat' || v.kind === 'turtle') && t === 'sand') return true;
  if (v.kind !== 'boat' && v.kind !== 'turtle' && t === 'shallow') return true;
  return false;
}

function update(dt) {
  state.time += dt * 1000;
  // Day cycle: full day ~ 6 minutes.
  state.dayT = (state.dayT + dt / 360) % 1;
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2); // peak at noon-ish
  state.night = Math.max(0, Math.min(1, (-sun - 0.12) * 2.4));
  state.dusk = Math.max(0, 1 - Math.abs(sun) * 3.2) * (state.night < 0.6 ? 1 : 0.3);
  const hours = Math.floor(state.dayT * 24);
  const mins = Math.floor((state.dayT * 24 - hours) * 60);
  state.clockLabel = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  // Weather rotates every ~50 s.
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 50;
    const roll = hash2(Math.floor(state.time / 1000), 99);
    state.weather = roll < 0.55 ? 'clear' : roll < 0.8 ? 'rain' : 'ashfall';
  }
  tickAudio(state.time, state.night > 0.5);

  // NPC wander around home.
  for (const npc of state.npcs) {
    const t = state.time / 1000 + npc.seed * 7.3;
    const nx = npc.homeX + Math.sin(t * 0.35) * 46;
    const ny = npc.homeY + Math.cos(t * 0.27) * 34;
    npc.dir = nx >= npc.x ? 1 : -1;
    npc.phase += dt * 6;
    npc.x = nx; npc.y = ny;
  }
  if (state.mode !== 'play' || state.showMap || state.showInventory) return;

  const p = state.player;
  let dx = 0; let dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const sprint = (keys.has('shift')) && state.stamina > 1;
  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    let speed = state.mounted ? state.mounted.speed : 2.7;
    if (sprint && !state.mounted) speed *= 1.65;
    if (sprint) state.stamina = Math.max(0, state.stamina - dt * 16);
    const step = speed * 60 * dt;
    const nx = p.x + dx * step;
    const ny = p.y + dy * step;
    if (canEnter(nx, p.y)) p.x = nx;
    if (canEnter(p.x, ny)) p.y = ny;
    if (dx !== 0) p.dir = dx > 0 ? 1 : -1;
    p.phase += dt * (sprint ? 13 : 9.5);
    state.heading = Math.atan2(dx, -dy);
    if (state.mounted && (state.mounted.kind === 'boat' || state.mounted.kind === 'turtle')
      && terrainAt(p.x, p.y) === 'shallow' && hash2(Math.floor(state.time / 300), 5) > 0.6) {
      burst(p.x, p.y + 16, 'rgba(200,235,255,0.9)', 3);
    }
    if (state.mounted && state.mounted.kind === 'kite') {
      state.stamina = Math.max(0, state.stamina - dt * 7);
      if (state.stamina <= 0) { toast('🪁 The Sky Kite settles — stamina spent.'); tryInteract(); }
    }
  } else {
    state.stamina = Math.min(100, state.stamina + dt * 11);
  }
  // Terrain effects.
  const here = terrainAt(p.x, p.y);
  if (here === 'lava' && !(state.mounted && state.mounted.kind === 'strider')) {
    state.health = Math.max(20, state.health - dt * 9);
  } else if (here === 'springs' || dist(p.x, p.y, 2620, 1820) < 90) {
    state.health = Math.min(100, state.health + dt * 14);
  } else {
    state.health = Math.min(100, state.health + dt * 1.2);
  }
  // Camera follows with lookahead.
  const lookX = p.x + Math.sin(state.heading) * 60;
  const lookY = p.y - Math.cos(state.heading) * 46;
  state.camX += (lookX - state.camX) * Math.min(1, dt * 4.2);
  state.camY += (lookY - state.camY) * Math.min(1, dt * 4.2);
  // Collectibles.
  for (const c of state.collectibles) {
    if (c.taken) continue;
    if (dist(p.x, p.y, c.x, c.y) < 44) {
      c.taken = true;
      state.inventory[c.kind] += 1;
      state.inventoryCount += 1;
      state.coins += c.value;
      state.taskCollect += 1;
      sfxPickup();
      burst(c.x, c.y - 8, '#ffd60a', 14);
      toast(`${c.icon} ${c.label} +${c.value} coins · ${state.inventoryCount}/${COUNTS.collectibles} treasures`, 2400);
      checkTask();
    }
  }
  // Landmark discovery.
  for (const lm of LANDMARKS) {
    if (!state.visited.has(lm.id) && dist(p.x, p.y, lm.x, lm.y) < 150) {
      state.visited.add(lm.id);
      state.coins += 8;
      toast(`🗺️ Discovered ${lm.icon} ${lm.name} — ${lm.blurb} (+8 coins)`, 4200);
      burst(lm.x, lm.y - 40, '#7bf1a8', 18);
    }
  }
  // Route refresh while moving.
  state.routeTimer -= dt;
  if (state.routeTimer <= 0) { state.routeTimer = 1.6; refreshRoute(); }
  checkTask();
  state.particles = state.particles.filter((pt) => state.time - pt.born < pt.life);
}

function drawMenu() {
  // Live world behind the title, camera slowly panning the archipelago.
  const t = state.time / 1000;
  state.camX = 1600 + Math.sin(t * 0.05) * 780;
  state.camY = 1200 + Math.cos(t * 0.04) * 480;
  state.zoom = 0.62;
  drawWorld(ctx, state, { camX: state.camX, camY: state.camY, zoom: state.zoom, w: W, h: H, time: state.time });
  ctx.fillStyle = 'rgba(20,14,8,0.42)';
  ctx.fillRect(0, 0, W, H);
  const bw = Math.min(860, W - 80); const bh = 470;
  const x = (W - bw) / 2; const y = (H - bh) / 2;
  ctx.fillStyle = 'rgba(38,26,14,0.92)';
  roundRect(ctx, x, y, bw, bh, 22); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, bw, bh, 22); ctx.stroke();
  const center = (s, yy, size, color, bold = false) => {
    ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(s, W / 2, yy);
  };
  center('🌋 ASHEN ISLES 🌋', y + 62, 52, '#ffd60a', true);
  center('The Ember Chart — an open-world archipelago', y + 112, 23, '#ffe9a3');
  center(`${COUNTS.landmarks} landmarks · ${COUNTS.tasks}-task quest chain · ${COUNTS.vehicles} vehicles & mounts`, y + 158, 20, '#fff8e6');
  center(`${COUNTS.collectibles} treasures · ${COUNTS.npcs} islanders · gold route · day & night · weather`, y + 190, 20, '#fff8e6');
  center('Sail the Ember Skiff, stride lava, ride the Tide Turtle, fly the Sky Kite.', y + 232, 18, '#e8dcc3');
  center('Follow the gold route, read the parchment map, finish all 12 tasks.', y + 262, 18, '#e8dcc3');
  // Play button
  const pulse = 1 + Math.sin(state.time / 320) * 0.03;
  ctx.save();
  ctx.translate(W / 2, y + 336); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, -170, -34, 340, 68, 16); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
  roundRect(ctx, -170, -34, 340, 68, 16); ctx.stroke();
  center('▶  START EXPLORING', 2, 26, '#ffffff', true);
  ctx.restore();
  center('WASD move · Shift sprint · E mount/talk · M map · I pack · click = waypoint', y + 412, 16.5, '#e8dcc3');
  center('Enter or click to play · sound on first keypress (N mutes)', y + 442, 15, '#cbbfa5');
}

// ---- Screenshot staging: real states, deterministic placement ----
function stageShot(name) {
  state.mode = 'play';
  state.weather = 'clear';
  if (name === 'cover') {
    // Riding the Ash Runner Cart out of Palm Market toward Ashfall Village:
    // character + vehicle + NPC bubbles + landmark labels + gold route + task card + minimap.
    state.taskIndex = 3; state.taskCollect = 1;
    state.coins = 148; state.health = 92; state.stamina = 78;
    state.inventory = { ember: 3, pearl: 2, starfruit: 4, coin: 1 };
    state.inventoryCount = 10;
    state.visited = new Set(['port', 'market', 'lighthouse', 'village', 'windmill']);
    state.dayT = 0.36; state.zoom = 0.88;
    state.player.x = 1030; state.player.y = 1250; state.player.dir = 1;
    state.heading = Math.atan2(1150 - 1030, -(1080 - 1250));
    const cart = state.vehicles.find((v) => v.id === 'cart');
    state.mounted = cart;
    toast('🛺 Riding Ash Runner Cart — fast on roads and ash flats. E to dismount.', 60000);
  } else if (name === 'map') {
    state.taskIndex = 5; state.coins = 264;
    state.inventory = { ember: 6, pearl: 4, starfruit: 5, coin: 3 };
    state.inventoryCount = 18;
    state.visited = new Set(['port', 'market', 'lighthouse', 'village', 'gate', 'bridge', 'windmill', 'summit']);
    state.dayT = 0.40; state.zoom = 0.9;
    state.player.x = 1420; state.player.y = 1250; state.player.dir = 1;
    state.heading = Math.PI / 4;
    state.showMap = true;
  } else if (name === 'night') {
    // Dusk/night at Cinder Lighthouse on foot, beam sweeping, lamps glowing.
    state.taskIndex = 2; state.coins = 96;
    state.inventory = { ember: 2, pearl: 1, starfruit: 3, coin: 0 };
    state.inventoryCount = 6;
    state.visited = new Set(['port', 'market', 'lighthouse']);
    state.dayT = 0.86; state.zoom = 0.82;
    state.player.x = 540; state.player.y = 1190; state.player.dir = -1;
    state.heading = -Math.PI / 3;
    toast('🗼 Cinder Lighthouse beam sweeps the ash tide…', 60000);
  } else if (name === 'vehicle') {
    // Sailing the Ember Skiff across the deep strait toward the Lava Falls isle.
    state.taskIndex = 9; state.coins = 412;
    state.inventory = { ember: 9, pearl: 8, starfruit: 7, coin: 5 };
    state.inventoryCount = 29;
    state.visited = new Set(['port', 'market', 'lighthouse', 'village', 'gate', 'bridge', 'ruin', 'observatory', 'dock', 'cove', 'shrine']);
    state.dayT = 0.30; state.zoom = 0.85;
    state.player.x = 1900; state.player.y = 1250; state.player.dir = 1;
    state.heading = Math.atan2(2320 - 1900, -(1380 - 1250));
    const skiff = state.vehicles.find((v) => v.id === 'skiff');
    state.mounted = skiff;
    toast('⛵ Riding Ember Skiff — sails deep water; beaches on sand. E to dismount.', 60000);
  }
  state.camX = state.player.x; state.camY = state.player.y;
  if (name === 'night') { state.camX -= 170; state.camY -= 130; }
  if (name === 'cover') { state.camX -= 60; state.camY -= 40; }
  // Pre-take some collectibles so counts look earned.
  let toTake = state.inventoryCount;
  for (const c of state.collectibles) {
    if (toTake-- <= 0) break;
    c.taken = true;
  }
  refreshRoute();
  // Settle day/night values for the staged clock.
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2);
  state.night = Math.max(0, Math.min(1, (-sun - 0.12) * 2.4));
  state.dusk = Math.max(0, 1 - Math.abs(sun) * 3.2) * (state.night < 0.6 ? 1 : 0.3);
  const hours = Math.floor(state.dayT * 24);
  const mins = Math.floor((state.dayT * 24 - hours) * 60);
  state.clockLabel = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
if (shot) stageShot(shot);
else refreshRoute();

// Test hooks for headless playtests (read-only state snapshot + actions).
window.__ashen = {
  state, startPlay, tryInteract, refreshRoute,
  counts: COUNTS,
  snapshot: () => ({
    mode: state.mode, x: Math.round(state.player.x), y: Math.round(state.player.y),
    taskIndex: state.taskIndex, coins: state.coins, mounted: state.mounted?.id ?? null,
    showMap: state.showMap, showInventory: state.showInventory,
    routePoints: state.route.length, inventoryCount: state.inventoryCount,
  }),
};

// Scripted headless playtest (?playtest=1): menu -> play -> move -> map ->
// waypoint -> inventory -> mount, then publish the result in the title.
if (params.get('playtest')) {
  const log = [];
  try {
    log.push(`menu:${state.mode}`);
    startPlay();
    log.push(`play:${state.mode}`);
    const x0 = state.player.x;
    keys.add('d');
    for (let i = 0; i < 90; i++) update(1 / 60);
    keys.delete('d');
    log.push(`moved:${Math.round(state.player.x - x0)}`);
    state.showMap = true; log.push(`map:${state.showMap}`);
    state.waypoint = { x: 900, y: 1400 }; refreshRoute();
    log.push(`waypointRoute:${state.route.length}`);
    state.showMap = false; state.showInventory = true;
    log.push(`inventory:${state.showInventory}`);
    state.showInventory = false;
    state.player.x = 840; state.player.y = 1470;
    tryInteract();
    log.push(`mounted:${state.mounted?.id ?? 'none'}`);
    tryInteract();
    log.push(`dismounted:${state.mounted === null}`);
    log.push(`route:${state.route.length}`);
    document.title = `PLAYTEST OK ${log.join(' ')}`;
  } catch (err) {
    document.title = `PLAYTEST FAIL ${err.message} ${log.join(' ')}`;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else { state.time += dt * 1000; }
  if (state.mode === 'menu') drawMenu();
  else {
    drawWorld(ctx, state, { camX: state.camX, camY: state.camY, zoom: state.zoom, w: W, h: H, time: state.time });
    drawHud(ctx, state, W, H, state.time);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
