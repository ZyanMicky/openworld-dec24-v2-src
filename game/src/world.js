// Ashen Isles world data: islands, landmarks, people, mounts, loot, tasks, routing.
// Pure data + pure functions so node selftests can verify the whole world headlessly.
export const WORLD_W = 3200;
export const WORLD_H = 2400;
export const CELL = 40;
export const GRID_W = WORLD_W / CELL;
export const GRID_H = WORLD_H / CELL;

export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Island ellipses: cx, cy, rx, ry, biome flavour.
export const ISLANDS = [
  { cx: 820, cy: 1250, rx: 700, ry: 560, kind: 'main' },
  { cx: 2050, cy: 620, rx: 620, ry: 430, kind: 'jungle' },
  { cx: 2450, cy: 1650, rx: 640, ry: 500, kind: 'ash' },
  { cx: 1150, cy: 420, rx: 430, ry: 260, kind: 'palm' },
  { cx: 2750, cy: 380, rx: 330, ry: 230, kind: 'coral' },
  { cx: 620, cy: 2050, rx: 420, ry: 270, kind: 'mangrove' },
  { cx: 1750, cy: 2050, rx: 360, ry: 240, kind: 'pearl' },
];
export const VOLCANO = { x: 2450, y: 1500, r: 330 };
export const SUMMIT = { x: 760, y: 820, r: 300 };

export function islandDepth(x, y) {
  let best = -1;
  for (const isl of ISLANDS) {
    const dx = (x - isl.cx) / isl.rx;
    const dy = (y - isl.cy) / isl.ry;
    const d = 1 - (dx * dx + dy * dy);
    if (d > best) best = d;
  }
  return best;
}
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

// Terrain ids: deep, shallow, sand, grass, jungle, ash, lava, snow, rock, mangrove
export function terrainAt(x, y) {
  const depth = islandDepth(x, y);
  const n = hash2(Math.floor(x / 90), Math.floor(y / 90));
  if (depth < -0.10) return 'deep';
  if (depth < 0.015) return 'shallow';
  if (depth < 0.10) return 'sand';
  const dv = dist(x, y, VOLCANO.x, VOLCANO.y);
  if (dv < 120) return 'lava';
  if (dv < VOLCANO.r) return n > 0.72 ? 'rock' : 'ash';
  const ds = dist(x, y, SUMMIT.x, SUMMIT.y);
  if (ds < 150) return 'snow';
  if (ds < SUMMIT.r) return n > 0.6 ? 'rock' : 'grass';
  if (x > 1500 && y < 1100) return n > 0.35 ? 'jungle' : 'grass';
  if (y > 1850 && x < 1150) return n > 0.45 ? 'mangrove' : 'grass';
  if (x > 1900 && y > 1200) return n > 0.5 ? 'ash' : 'grass';
  return n > 0.78 ? 'jungle' : 'grass';
}
export const TERRAIN_COST = {
  deep: 99, shallow: 6, sand: 1.4, grass: 1, jungle: 2.2, ash: 1.8,
  lava: 99, snow: 2.6, rock: 3.2, mangrove: 2.8,
};
export function passableOnFoot(x, y) {
  const t = terrainAt(x, y);
  return t !== 'deep' && t !== 'lava';
}

export const LANDMARKS = [
  { id: 'port', name: 'Ember Port', x: 520, y: 1420, icon: '⚓', kind: 'port', blurb: 'Ferry bells and tar-smoke docks' },
  { id: 'lighthouse', name: 'Cinder Lighthouse', x: 300, y: 980, icon: '🗼', kind: 'lighthouse', blurb: 'Its beam sweeps the ash tide' },
  { id: 'market', name: 'Palm Market', x: 900, y: 1400, icon: '🏮', kind: 'market', blurb: 'Starfruit, sailcloth and gossip' },
  { id: 'village', name: 'Ashfall Village', x: 1150, y: 1080, icon: '🏠', kind: 'village', blurb: 'Roofs swept clean every dawn' },
  { id: 'gate', name: 'Obsidian Gate', x: 1420, y: 1250, icon: '⛩', kind: 'gate', blurb: 'Black glass arch to the east isles' },
  { id: 'falls', name: 'Lava Falls', x: 2320, y: 1380, icon: '🌋', kind: 'falls', blurb: 'A slow river of fire' },
  { id: 'springs', name: 'Sulfur Springs', x: 2620, y: 1820, icon: '♨', kind: 'springs', blurb: 'Golden pools, rotten-egg perfume' },
  { id: 'ruin', name: 'Kael Jungle Ruin', x: 2050, y: 560, icon: '🗿', kind: 'ruin', blurb: 'Stone faces under the canopy' },
  { id: 'bridge', name: 'Sky Bridge', x: 1680, y: 900, icon: '🌉', kind: 'bridge', blurb: 'Rope and plank over the strait' },
  { id: 'cove', name: 'Pearl Cove', x: 1750, y: 2050, icon: '🐚', kind: 'cove', blurb: 'Oysters glitter at low tide' },
  { id: 'shrine', name: 'Turtle Shrine', x: 620, y: 2050, icon: '🐢', kind: 'shrine', blurb: 'Offerings of mango and shell' },
  { id: 'windmill', name: 'Windmill Ridge', x: 1080, y: 760, icon: '🌀', kind: 'windmill', blurb: 'Sails creak over wheat terraces' },
  { id: 'dock', name: 'Coral Dock', x: 2750, y: 400, icon: '🪸', kind: 'dock', blurb: 'Pink coral piers, glassy water' },
  { id: 'summit', name: 'Smoke Peak Summit', x: 760, y: 820, icon: '🏔', kind: 'summit', blurb: 'Snow above a warm sea' },
  { id: 'cave', name: 'Crystal Cave', x: 2150, y: 1950, icon: '💎', kind: 'cave', blurb: 'Violet crystals hum softly' },
  { id: 'maze', name: 'Mangrove Maze', x: 420, y: 1980, icon: '🌿', kind: 'maze', blurb: 'Roots, mud and fireflies' },
  { id: 'observatory', name: 'Star Observatory', x: 2450, y: 760, icon: '🔭', kind: 'observatory', blurb: 'Charts of the ember constellations' },
  { id: 'bell', name: 'Sunken Bell', x: 1550, y: 1600, icon: '🔔', kind: 'bell', blurb: 'It tolls under the waves at dusk' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Roads: polylines joining landmarks (drawn, and cheap for the router).
export const ROADS = [
  ['port', 'market'], ['market', 'village'], ['village', 'gate'], ['port', 'lighthouse'],
  ['market', 'windmill'], ['windmill', 'summit'], ['village', 'bridge'], ['bridge', 'ruin'],
  ['ruin', 'observatory'], ['observatory', 'dock'], ['gate', 'falls'], ['falls', 'springs'],
  ['springs', 'cave'], ['port', 'shrine'], ['shrine', 'maze'], ['market', 'cove'],
  ['cove', 'cave'], ['gate', 'bell'], ['village', 'lighthouse'],
];
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, ax + t * dx, ay + t * dy);
}
export function nearRoad(x, y) {
  for (const [a, b] of ROADS) {
    const A = landmarkById(a); const B = landmarkById(b);
    if (segDist(x, y, A.x, A.y, B.x, B.y) < 34) return true;
  }
  return false;
}

export const NPCS = [
  { name: 'Mara the Ferryman', x: 560, y: 1460, color: '#e4572e', line: 'Tide is kind today. Ride my skiff east!' },
  { name: 'Old Bento', x: 340, y: 1020, color: '#f2c14e', line: 'Keep the Cinder light burning, chartmaker.' },
  { name: 'Suki Spice-Seller', x: 930, y: 1370, color: '#d1495b', line: 'Starfruit! Sweet as a comet tail!' },
  { name: 'Pell the Roofer', x: 1180, y: 1110, color: '#7fb069', line: 'Ash again. My broom earns its keep.' },
  { name: 'Warden Ivo', x: 1450, y: 1220, color: '#30638e', line: 'Through the Obsidian Gate, mind the heat.' },
  { name: 'Nix the Diver', x: 1780, y: 2020, color: '#2ec4b6', line: 'Pearls hide where the cove turns gold.' },
  { name: 'Grandma Tui', x: 650, y: 2020, color: '#9b5de5', line: 'The turtle hears every honest wish.' },
  { name: 'Fenn Windmiller', x: 1110, y: 730, color: '#ef476f', line: 'Wind from the peak — good milling!' },
  { name: 'Captain Rook', x: 2720, y: 430, color: '#118ab2', line: 'Coral Dock: finest harbour in the Isles.' },
  { name: 'Sage Ondine', x: 2420, y: 790, color: '#ffd166', line: 'Tonight the Ember Crown rises early.' },
  { name: 'Kito the Smith', x: 2280, y: 1420, color: '#e07a5f', line: 'Lava-forged blades never dull.' },
  { name: 'Luma Bathkeeper', x: 2590, y: 1790, color: '#81b29a', line: 'Sulfur soak cures every road ache.' },
  { name: 'Professor Kael Jr.', x: 2080, y: 600, color: '#f4f1de', line: 'These stone faces predate the volcano!' },
  { name: 'Pippa Bridgewright', x: 1710, y: 870, color: '#ff9f1c', line: 'Sky Bridge sways, but she holds.' },
  { name: 'Yara Crystal-Miner', x: 2120, y: 1920, color: '#c77dff', line: 'Listen — the cave crystals are humming.' },
  { name: 'Moss the Guide', x: 450, y: 1950, color: '#588157', line: 'In the Mangrove Maze, follow fireflies.' },
  { name: 'Bellkeeper Ana', x: 1520, y: 1570, color: '#e9c46a', line: 'Hear it? The Sunken Bell tolls at dusk.' },
  { name: 'Summit Hermit Ulu', x: 790, y: 850, color: '#a8dadc', line: 'From Smoke Peak you can see tomorrow.' },
  { name: 'Dario Cart-Driver', x: 870, y: 1440, color: '#bc6c25', line: 'My Ash Runner outruns the ash storm!' },
  { name: 'Wren Kite-Maker', x: 1290, y: 1130, color: '#ff70a6', line: 'A sky kite turns the whole map small.' },
];

export const VEHICLES = [
  { id: 'skiff', name: 'Ember Skiff', icon: '⛵', x: 470, y: 1520, kind: 'boat', speed: 3.4, terrain: ['deep', 'shallow'], blurb: 'Sails deep water; beaches on sand' },
  { id: 'cart', name: 'Ash Runner Cart', icon: '🛺', x: 840, y: 1470, kind: 'cart', speed: 4.2, terrain: ['sand', 'grass', 'ash'], blurb: 'Fast on roads and ash flats' },
  { id: 'strider', name: 'Lava Strider', icon: '🦎', x: 2260, y: 1460, kind: 'strider', speed: 3.0, terrain: ['ash', 'rock', 'sand', 'grass', 'lava'], blurb: 'Stilt legs stride over lava edges' },
  { id: 'turtle', name: 'Tide Turtle', icon: '🐢', x: 640, y: 2140, kind: 'turtle', speed: 2.2, terrain: ['deep', 'shallow', 'sand'], blurb: 'Slow, serene, unsinkable' },
  { id: 'ram', name: 'Ridge Ram', icon: '🐏', x: 1040, y: 800, kind: 'ram', speed: 3.1, terrain: ['grass', 'rock', 'snow', 'sand'], blurb: 'Climbs snow and rock with ease' },
  { id: 'kite', name: 'Sky Kite', icon: '🪁', x: 1250, y: 1010, kind: 'kite', speed: 4.6, terrain: ['any'], blurb: 'Flies anywhere; drains stamina' },
];

// 72 collectibles, seeded placement, kinds cycle; pearls favour shallow water.
export const COLLECTIBLES = (() => {
  const rnd = mulberry(20261224);
  const kinds = [
    { kind: 'ember', icon: '🔶', label: 'Ember Shard', value: 6 },
    { kind: 'pearl', icon: '🦪', label: 'Tide Pearl', value: 9 },
    { kind: 'starfruit', icon: '⭐', label: 'Starfruit', value: 4 },
    { kind: 'coin', icon: '🪙', label: 'Relic Coin', value: 12 },
  ];
  const out = [];
  let guard = 0;
  while (out.length < 72 && guard++ < 20000) {
    const x = 120 + rnd() * (WORLD_W - 240);
    const y = 120 + rnd() * (WORLD_H - 240);
    const t = terrainAt(x, y);
    const spec = kinds[out.length % 4];
    if (spec.kind === 'pearl') { if (t !== 'shallow' && t !== 'sand') continue; }
    else if (t === 'deep' || t === 'lava') continue;
    if (out.some((c) => dist(c.x, c.y, x, y) < 90)) continue;
    out.push({ id: out.length, x: Math.round(x), y: Math.round(y), ...spec });
  }
  return out;
})();

// 12-task quest chain across the whole archipelago.
export const TASKS = [
  { id: 1, title: 'Meet Mara at Ember Port', target: 'port', need: 'talk', npc: 'Mara the Ferryman', reward: 20, text: 'The ferryman knows every current.' },
  { id: 2, title: 'Buy starfruit at Palm Market', target: 'market', need: 'collect', count: 2, reward: 25, text: 'Gather 2 collectibles on the way.' },
  { id: 3, title: 'Light the Cinder Lighthouse', target: 'lighthouse', need: 'reach', reward: 30, text: 'Old Bento waits by the beam.' },
  { id: 4, title: 'Sweep ash in Ashfall Village', target: 'village', need: 'collect', count: 3, reward: 35, text: 'Collect 3 more treasures en route.' },
  { id: 5, title: 'Ride a vehicle through Obsidian Gate', target: 'gate', need: 'vehicle', reward: 40, text: 'Any mount or cart will do.' },
  { id: 6, title: 'Cross the Sky Bridge', target: 'bridge', need: 'reach', reward: 45, text: 'Pippa swears it holds.' },
  { id: 7, title: 'Read the Kael Jungle Ruin', target: 'ruin', need: 'reach', reward: 50, text: 'Stone faces under the canopy.' },
  { id: 8, title: 'Chart stars at the Observatory', target: 'observatory', need: 'reach', reward: 55, text: 'Sage Ondine charts the Ember Crown.' },
  { id: 9, title: 'Sail or swim to Coral Dock', target: 'dock', need: 'vehicle', reward: 60, text: 'A boat makes this crossing sweet.' },
  { id: 10, title: 'Face the Lava Falls', target: 'falls', need: 'reach', reward: 70, text: 'Kito forges blades in the glow.' },
  { id: 11, title: 'Soak at Sulfur Springs', target: 'springs', need: 'reach', reward: 80, text: 'Luma keeps the golden pools.' },
  { id: 12, title: 'Crown the chart at Smoke Peak', target: 'summit', need: 'reach', reward: 120, text: 'Finish the Ember Chart above the sea.' },
];

// A* over the terrain grid; mode: foot | boat | fly. Returns world points.
export function findRoute(sx, sy, tx, ty, mode = 'foot') {
  const gx = (v) => Math.max(0, Math.min(GRID_W - 1, Math.floor(v / CELL)));
  const gy = (v) => Math.max(0, Math.min(GRID_H - 1, Math.floor(v / CELL)));
  const start = gy(sy) * GRID_W + gx(sx);
  const goal = gy(ty) * GRID_W + gx(tx);
  const costOf = (cx, cy) => {
    const x = cx * CELL + CELL / 2; const y = cy * CELL + CELL / 2;
    const t = terrainAt(x, y);
    // Start/goal cells are always enterable (a dock goal sits on land, a boat
    // start may nose onto sand); cells beside the goal get a beach approach.
    const cellIndex = cy * GRID_W + cx;
    if (cellIndex === start || cellIndex === goal) return 1;
    // Six-cell beach approach so a boat route can reach a dock set inland.
    if (Math.abs(cx - (goal % GRID_W)) <= 6 && Math.abs(cy - Math.floor(goal / GRID_W)) <= 6) return 6;
    if (Math.abs(cx - (start % GRID_W)) <= 6 && Math.abs(cy - Math.floor(start / GRID_W)) <= 6) return 6;
    if (mode === 'fly') return 1;
    if (mode === 'boat') return (t === 'deep' || t === 'shallow') ? 1 : (t === 'sand' ? 8 : 99);
    let c = TERRAIN_COST[t];
    if (c < 90 && nearRoad(x, y)) c *= 0.45;
    return c;
  };
  const open = new Map([[start, 0]]);
  const came = new Map();
  const gScore = new Map([[start, 0]]);
  const h = (i) => {
    const dx = (i % GRID_W) - (goal % GRID_W);
    const dy = Math.floor(i / GRID_W) - Math.floor(goal / GRID_W);
    return Math.hypot(dx, dy);
  };
  let guard = 0;
  while (open.size && guard++ < 20000) {
    let cur = -1; let best = Infinity;
    for (const [i, f] of open) if (f < best) { best = f; cur = i; }
    if (cur === goal) {
      const path = [];
      let node = cur;
      while (node !== undefined) {
        path.push({ x: (node % GRID_W) * CELL + CELL / 2, y: Math.floor(node / GRID_W) * CELL + CELL / 2 });
        node = came.get(node);
      }
      path.reverse();
      path.push({ x: tx, y: ty });
      return path;
    }
    open.delete(cur);
    const cx = cur % GRID_W; const cy = Math.floor(cur / GRID_W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx; const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const ni = ny * GRID_W + nx;
      const step = costOf(nx, ny);
      if (step >= 90) continue;
      const ng = gScore.get(cur) + step * (dx && dy ? 1.414 : 1);
      if (ng < (gScore.get(ni) ?? Infinity)) {
        gScore.set(ni, ng);
        came.set(ni, cur);
        open.set(ni, ng + h(ni));
      }
    }
  }
  return [{ x: sx, y: sy }, { x: tx, y: ty }];
}
export function routeLength(route) {
  let total = 0;
  for (let i = 1; i < route.length; i++) total += dist(route[i - 1].x, route[i - 1].y, route[i].x, route[i].y);
  return total;
}
export const COUNTS = {
  landmarks: LANDMARKS.length, tasks: TASKS.length, vehicles: VEHICLES.length,
  collectibles: COLLECTIBLES.length, npcs: NPCS.length,
};
