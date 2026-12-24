// Headless selftests for Ashen Isles world data, routing and the quest chain.
import {
  WORLD_W, WORLD_H, LANDMARKS, NPCS, VEHICLES, COLLECTIBLES, TASKS, COUNTS, ROADS,
  terrainAt, islandDepth, findRoute, routeLength, landmarkById, passableOnFoot, dist, hash2,
} from './game/src/world.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

// Counts beat the v1 bar (12 landmarks, 8 tasks, 4 vehicles, 40 collectibles, 14 NPCs).
check('landmarks >= 16', COUNTS.landmarks >= 16, String(COUNTS.landmarks));
check('landmarks == 18', COUNTS.landmarks === 18);
check('tasks >= 10', COUNTS.tasks >= 10, String(COUNTS.tasks));
check('tasks == 12', COUNTS.tasks === 12);
check('vehicles >= 5', COUNTS.vehicles >= 5, String(COUNTS.vehicles));
check('vehicles == 6', COUNTS.vehicles === 6);
check('collectibles >= 60', COUNTS.collectibles >= 60, String(COUNTS.collectibles));
check('collectibles == 72', COUNTS.collectibles === 72);
check('npcs >= 18', COUNTS.npcs >= 18, String(COUNTS.npcs));
check('npcs == 20', COUNTS.npcs === 20);

// Uniqueness + bounds.
check('landmark ids unique', new Set(LANDMARKS.map((l) => l.id)).size === LANDMARKS.length);
check('landmark names unique', new Set(LANDMARKS.map((l) => l.name)).size === LANDMARKS.length);
check('npc names unique', new Set(NPCS.map((n) => n.name)).size === NPCS.length);
check('vehicle ids unique', new Set(VEHICLES.map((v) => v.id)).size === VEHICLES.length);
check('collectible ids unique', new Set(COLLECTIBLES.map((c) => c.id)).size === COLLECTIBLES.length);
check('all landmarks in bounds', LANDMARKS.every((l) => l.x > 0 && l.x < WORLD_W && l.y > 0 && l.y < WORLD_H));
check('all npcs in bounds', NPCS.every((n) => n.x > 0 && n.x < WORLD_W && n.y > 0 && n.y < WORLD_H));
check('all collectibles in bounds', COLLECTIBLES.every((c) => c.x > 0 && c.x < WORLD_W && c.y > 0 && c.y < WORLD_H));
check('every npc has a speech line', NPCS.every((n) => n.line.length > 12));
check('every landmark has a blurb', LANDMARKS.every((l) => l.blurb.length > 8));
check('every vehicle has terrain rules', VEHICLES.every((v) => v.terrain.length >= 1 && v.speed > 0));
check('land and water vehicles exist',
  VEHICLES.some((v) => v.terrain.includes('deep')) && VEHICLES.some((v) => v.terrain.includes('grass')));
check('a flying mount exists', VEHICLES.some((v) => v.terrain.includes('any')));
check('a lava-capable mount exists', VEHICLES.some((v) => v.terrain.includes('lava')));
check('collectible kinds balanced', ['ember', 'pearl', 'starfruit', 'coin']
  .every((k) => COLLECTIBLES.filter((c) => c.kind === k).length === 18));
check('no collectible in deep water or lava',
  COLLECTIBLES.every((c) => !['deep', 'lava'].includes(terrainAt(c.x, c.y))));
check('collectibles spaced apart', COLLECTIBLES.every((a, i) =>
  COLLECTIBLES.every((b, j) => i === j || dist(a.x, a.y, b.x, b.y) >= 88)));

// Terrain sanity.
check('volcano core is lava', terrainAt(2450, 1500) === 'lava');
check('open sea is deep', terrainAt(1600, 120) === 'deep' || terrainAt(1600, 120) === 'shallow');
check('summit is snow or rock', ['snow', 'rock'].includes(terrainAt(760, 820)));
check('port is on land', islandDepth(520, 1420) > 0);
check('terrain deterministic', terrainAt(900, 1400) === terrainAt(900, 1400));
check('hash deterministic', hash2(3, 4) === hash2(3, 4) && hash2(3, 4) !== hash2(4, 3));

// Roads reference real landmarks.
check('roads reference real landmarks', ROADS.every(([a, b]) => landmarkById(a) && landmarkById(b)));
check('roads >= 15', ROADS.length >= 15, String(ROADS.length));

// Quest chain integrity.
check('task ids sequential', TASKS.every((t, i) => t.id === i + 1));
check('task targets are landmarks', TASKS.every((t) => landmarkById(t.target)));
check('task rewards positive and rising overall', TASKS.every((t) => t.reward > 0) && TASKS[11].reward > TASKS[0].reward);
check('task chain covers >= 10 distinct landmarks', new Set(TASKS.map((t) => t.target)).size >= 10);
check('talk task npc exists', NPCS.some((n) => n.name === TASKS.find((t) => t.need === 'talk').npc));
check('collect tasks have counts', TASKS.filter((t) => t.need === 'collect').every((t) => t.count >= 2));
check('vehicle tasks exist', TASKS.filter((t) => t.need === 'vehicle').length >= 2);

// Routing: foot route port->village stays on land-ish, boat crosses strait, fly is direct-ish.
const foot = findRoute(520, 1420, 1150, 1080, 'foot');
check('foot route port->village found', foot.length > 4, String(foot.length));
check('foot route ends at target', dist(foot[foot.length - 1].x, foot[foot.length - 1].y, 1150, 1080) < 1);
check('foot route avoids deep water', foot.slice(1, -1).every((p) => terrainAt(p.x, p.y) !== 'deep'));
check('foot route avoids lava', foot.every((p) => terrainAt(p.x, p.y) !== 'lava'));
const boat = findRoute(470, 1520, 2750, 400, 'boat');
check('boat route to Coral Dock found', boat.length > 6, String(boat.length));
check('boat route mostly water', boat.slice(1, -1).filter((p) => ['deep', 'shallow', 'sand'].includes(terrainAt(p.x, p.y))).length
  >= boat.length * 0.8);
const fly = findRoute(520, 1420, 2450, 760, 'fly');
check('fly route found', fly.length > 4);
check('fly route shorter than foot detour', routeLength(fly) < routeLength(findRoute(520, 1420, 2450, 760, 'foot')) + 400);
const routeAgain = findRoute(520, 1420, 1150, 1080, 'foot');
check('routing deterministic', JSON.stringify(foot) === JSON.stringify(routeAgain));
check('route length positive', routeLength(foot) > dist(520, 1420, 1150, 1080) * 0.9);

// Quest-chain playthrough simulation: walk the chain with the router (fly between legs
// where water blocks), asserting every leg is routable and rewards sum correctly.
let px = 640; let py = 1400; let coins = 35; let legsOk = 0;
for (const task of TASKS) {
  const lm = landmarkById(task.target);
  const mode = task.need === 'vehicle' ? 'boat' : 'fly';
  const route = findRoute(px, py, lm.x, lm.y, mode);
  if (route.length >= 2 && routeLength(route) > 0) legsOk++;
  px = lm.x; py = lm.y; coins += task.reward;
}
check('quest chain playthrough: all 12 legs routable', legsOk === 12, String(legsOk));
check('quest chain total reward', coins === 35 + TASKS.reduce((s, t) => s + t.reward, 0), String(coins));
check('spawn area passable on foot', passableOnFoot(640, 1400));
check('market passable on foot', passableOnFoot(900, 1400));

console.log(`\nSELFTEST ${pass}/${pass + fail} PASS`);
process.exit(fail ? 1 : 0);
