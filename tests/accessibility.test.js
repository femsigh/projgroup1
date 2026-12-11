//Stair avoidance and wheelchair routing.
//"avoidStairs" makes stairs 4x as costly but still allows them.
//"wheelchair" blocks stairs and any slope steeper than the ADA ramp limit (8.33%), so its routes never use them,
//and when stairs are the only way it must say "no route".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRouteFinder } from '../src/routing.js';
import { PROFILES, ADA_MAX_RAMP_SLOPE, accessibilityFactor, edgeweight } from '../src/weights.js';

const noStairs = (r) => r.edges.every((e) => e.type !== 'stairs');

//Builds map data from [from, to, length, extra] edges, with made-up coordinates.
function mapFrom(edgeList) {
  const ids = [...new Set(edgeList.flatMap(([a, b]) => [a, b]))];
  return {
    nodes: ids.map((id, i) => ({ id, lat: 34.24 + i * 1e-4, lng: -118.53 })),
    edges: edgeList.map(([from, to, length, extra = {}]) => ({ from, to, length, type: 'walkway', ...extra })),
  };
}

// ---------- accessibility factor ----------

test('AC1 stairs factor per profile: 1, 1, 4, blocked', () => {
  const stairs = { type: 'stairs', length: 10 };
  assert.equal(accessibilityFactor(stairs, PROFILES.distanceOnly), 1);
  assert.equal(accessibilityFactor(stairs, PROFILES.standard), 1);
  assert.equal(accessibilityFactor(stairs, PROFILES.avoidStairs), 4);
  assert.equal(accessibilityFactor(stairs, PROFILES.wheelchair), Infinity);
  assert.equal(edgeweight(stairs, PROFILES.wheelchair, 0), Infinity);
  assert.equal(edgeweight(stairs, PROFILES.avoidStairs, 0), 40);
});

test('AC2 wheelchair slope limit: 8.33% is allowed, steeper is blocked', () => {
  assert.equal(ADA_MAX_RAMP_SLOPE, 8.33);
  const at = { type: 'walkway', slopePct: 8.33 };
  assert.ok(Math.abs(accessibilityFactor(at, PROFILES.wheelchair) - (1 + 0.5 * 8.33)) < 1e-9);
  assert.equal(accessibilityFactor({ type: 'walkway', slopePct: 8.34 }, PROFILES.wheelchair), Infinity);
});

test('AC3 downhill slopes count the same as uphill', () => {
  assert.equal(accessibilityFactor({ type: 'walkway', slopePct: -9 }, PROFILES.wheelchair), Infinity);
  assert.equal(
    accessibilityFactor({ type: 'walkway', slopePct: -5 }, PROFILES.avoidStairs),
    accessibilityFactor({ type: 'walkway', slopePct: 5 }, PROFILES.avoidStairs),
  );
});

test('AC4 slope penalty only for avoidStairs and wheelchair; flat paths cost nothing extra', () => {
  const ramp = { type: 'walkway', slopePct: 5 };
  assert.equal(accessibilityFactor(ramp, PROFILES.distanceOnly), 1);
  assert.equal(accessibilityFactor(ramp, PROFILES.avoidStairs), 1 + 0.3 * 5);
  assert.equal(accessibilityFactor(ramp, PROFILES.wheelchair), 1 + 0.5 * 5);
  for (const p of Object.values(PROFILES)) assert.equal(accessibilityFactor({ type: 'walkway' }, p), 1);
});

// ---------- routing with stairs ----------

//Stairs A-B are 10 m. The ramp around A-C-B is 30 m: more than 10 but less than 4 x 10.
const shortDetour = createRouteFinder(mapFrom([
  ['A', 'B', 10, { type: 'stairs' }], ['A', 'C', 15], ['C', 'B', 15],
]));

test('AC5 shortest walk takes the stairs', () => {
  const r = shortDetour('A', 'B', { profileName: 'distanceOnly' });
  assert.deepEqual(r.path, ['A', 'B']);
  assert.equal(r.distanceMeters, 10);
});

test('AC6 avoid stairs takes a detour when it costs less than 4x the stairs', () => {
  const r = shortDetour('A', 'B', { profileName: 'avoidStairs', time: '03:00' });
  assert.deepEqual(r.path, ['A', 'C', 'B']);
  assert.ok(noStairs(r));
  assert.equal(r.distanceMeters, 30);
});

//Stairs A-B are 10 m; the only way around is 100 m, more than 4 x 10.
const longDetour = createRouteFinder(mapFrom([
  ['A', 'B', 10, { type: 'stairs' }], ['A', 'C', 50], ['C', 'B', 50],
]));

test('AC7 avoid stairs still uses the stairs when the detour is too long', () => {
  const r = longDetour('A', 'B', { profileName: 'avoidStairs', time: '03:00' });
  assert.deepEqual(r.path, ['A', 'B']);
  assert.equal(r.weightedCost, 40);       //10 m x 4 penalty
  assert.equal(r.distanceMeters, 10);     //but the real distance is still 10 m
});

test('AC8 wheelchair never takes stairs, however long the detour', () => {
  const r = longDetour('A', 'B', { profileName: 'wheelchair', time: '03:00' });
  assert.deepEqual(r.path, ['A', 'C', 'B']);
  assert.ok(noStairs(r));
  assert.equal(r.distanceMeters, 100);
  assert.equal(r.estimatedWalkingMinutes, 1.7);  //100 m at 1.0 m/s = 1.67 min
});

test('AC9 wheelchair: "no route" when stairs are the only way', () => {
  const stairsOnly = createRouteFinder(mapFrom([['A', 'B', 10, { type: 'stairs' }], ['B', 'C', 20]]));
  const r = stairsOnly('A', 'C', { profileName: 'wheelchair' });
  assert.equal(r.found, false);
  assert.equal(r.distanceMeters, null);
  assert.equal(r.estimatedWalkingMinutes, null);
  //The other profiles can still get there.
  for (const profileName of ['distanceOnly', 'standard', 'avoidStairs']) {
    assert.equal(stairsOnly('A', 'C', { profileName }).found, true, profileName);
  }
});

test('AC10 wheelchair avoids a steep ramp; other profiles take it', () => {
  const steep = createRouteFinder(mapFrom([
    ['A', 'B', 10, { slopePct: 12 }], ['A', 'C', 40], ['C', 'B', 40],
  ]));
  assert.deepEqual(steep('A', 'B', { profileName: 'distanceOnly' }).path, ['A', 'B']);
  assert.deepEqual(steep('A', 'B', { profileName: 'wheelchair', time: '03:00' }).path, ['A', 'C', 'B']);
});

test('AC11 wheelchair: "no route" when a too-steep ramp is the only way', () => {
  const steepOnly = createRouteFinder(mapFrom([['A', 'B', 10, { slopePct: 9 }]]));
  assert.equal(steepOnly('A', 'B', { profileName: 'wheelchair' }).found, false);
  assert.equal(steepOnly('A', 'B', { profileName: 'avoidStairs' }).found, true);
});

test('AC12 wheelchair prefers a gentler ramp over a shorter, steeper (but legal) one', () => {
  //Direct ramp: 20 m at 8% -> 20 x (1 + 0.5 x 8) = 100. Flat way around: 60 m -> 60.
  const ramps = createRouteFinder(mapFrom([
    ['A', 'B', 20, { slopePct: 8 }], ['A', 'C', 30], ['C', 'B', 30],
  ]));
  assert.deepEqual(ramps('A', 'B', { profileName: 'wheelchair', time: '03:00' }).path, ['A', 'C', 'B']);
  assert.deepEqual(ramps('A', 'B', { profileName: 'distanceOnly' }).path, ['A', 'B']);
});

// ---------- Real campus graph ----------

const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (npm run build:graph)';

test('AC13 real CSUN graph: Sagebrush Hall stair examples from the README', { skip }, async () => {
  const { findRoute } = await import('../src/routing.js');
  const fewer = findRoute('sagebrush-hall', 'arbor-grill', { profileName: 'avoidStairs', time: '12:50' });
  assert.equal(fewer.found, true);
  assert.equal(fewer.distanceMeters, 343.2);
  assert.equal(fewer.estimatedWalkingMinutes, 4.8);
  //"Exclude stairs" finds no restaurant at all from Sagebrush Hall.
  const { readFileSync } = await import('node:fs');
  const restaurants = JSON.parse(readFileSync(campusFile, 'utf8')).nodes.filter((n) => n.type === 'restaurant');
  for (const d of restaurants) {
    assert.equal(findRoute('sagebrush-hall', d.id, { profileName: 'wheelchair', time: '12:50' }).found, false, d.id);
  }
});

test('AC14 real CSUN graph: no wheelchair route to any restaurant uses stairs', { skip }, async () => {
  const { readFileSync } = await import('node:fs');
  const { findRoute } = await import('../src/routing.js');
  const graph = JSON.parse(readFileSync(campusFile, 'utf8'));
  const buildings = graph.nodes.filter((n) => n.type === 'building');
  const restaurants = graph.nodes.filter((n) => n.type === 'restaurant');
  let found = 0;
  for (const b of buildings) {
    for (const d of restaurants) {
      const r = findRoute(b.id, d.id, { profileName: 'wheelchair', time: '12:50' });
      if (!r.found) continue;
      assert.ok(noStairs(r), `${b.id} -> ${d.id} uses stairs`);
      found++;
    }
  }
  assert.ok(found > 1000, `only ${found} wheelchair routes found`);
});
