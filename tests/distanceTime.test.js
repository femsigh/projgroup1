//Distance and walking-time calculations.
//routing.js turns Dijkstra's answer into what the map shows: coordinates, distance in meters and miles,
//and estimated walking minutes. Distance must be the real meters walked (the sum of edge lengths),
//not the weighted cost Dijkstra used to rank the route.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRouteFinder } from '../src/routing.js';
import {
  PROFILES, METERS_PER_MILE, metersToMiles, walkingMinutes, parseTime, formatTime,
  timeMultipler, congestionAt, edgeweight,
} from '../src/weights.js';

//A straight line of three points: A -> B is 420 m, B -> C is 420 m, so A -> C is 840 m.
//The direct A-C edge (1000 m) is longer, so the shortest route goes through B.
//840 m at 1.4 m/s is exactly 600 s = 10 minutes.
const line = {
  nodes: [
    { id: 'A', lat: 34.2400, lng: -118.5300 },
    { id: 'B', lat: 34.2410, lng: -118.5310 },
    { id: 'C', lat: 34.2420, lng: -118.5320 },
  ],
  edges: [
    { from: 'A', to: 'B', length: 420, type: 'walkway' },
    { from: 'B', to: 'C', length: 420, type: 'walkway' },
    { from: 'A', to: 'C', length: 1000, type: 'walkway' },
  ],
};
const findRoute = createRouteFinder(line);

// ---------- weights.js helpers ----------

test('DT1 meters to miles', () => {
  assert.equal(metersToMiles(0), 0);
  assert.equal(metersToMiles(METERS_PER_MILE), 1);
  assert.equal(metersToMiles(1609.344 * 2.5), 2.5);
});

test('DT2 walking minutes = meters / speed / 60', () => {
  //84 / 1.4 isn't exact in floating point, so compare within a tiny tolerance.
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  close(walkingMinutes(84, 1.4), 1);              //84 m at 1.4 m/s is 60 s
  close(walkingMinutes(840), 10);                 //default speed is 1.4 m/s
  assert.equal(walkingMinutes(600, 1.0), 10);
  assert.equal(walkingMinutes(0), 0);
  assert.throws(() => walkingMinutes(100, 0), /greater than zero/);
  assert.throws(() => walkingMinutes(100, -1), /greater than zero/);
});

test('DT3 time parsing and formatting', () => {
  assert.equal(parseTime('00:00'), 0);
  assert.equal(parseTime('12:50'), 770);
  assert.equal(parseTime('9:05'), 545);           //one-digit hour is fine
  assert.equal(parseTime(1440 + 30), 30);         //minutes wrap past midnight
  assert.equal(parseTime(-10), 1430);             //and before midnight
  assert.equal(formatTime(770), '12:50');
  assert.equal(formatTime(parseTime('07:05')), '07:05');
});

test('DT4 crowd multiplier: quiet at night, extra at class change and near dining at lunch', () => {
  assert.equal(timeMultipler(parseTime('03:00')), 0.05);
  assert.equal(timeMultipler(parseTime('12:20')), 1.3);                //lunch, mid-class
  assert.ok(Math.abs(timeMultipler(parseTime('12:50')) - 1.3 * 1.3) < 1e-9); //plus class change
  assert.ok(Math.abs(timeMultipler(parseTime('12:20'), true) - 1.3 * 1.4) < 1e-9); //near dining at lunch
  assert.equal(timeMultipler(parseTime('16:20'), true), 1.0);          //near dining, but not lunch
});

test('DT5 congestion is capped at 1 and missing congestion counts as 0', () => {
  assert.equal(congestionAt({ congestion: 1 }, parseTime('12:50')), 1);
  assert.equal(congestionAt({}, parseTime('12:50')), 0);
});

test('DT6 edge weight formula: length x (1 + alpha x congestion) x accessibility', () => {
  const edge = { length: 100, type: 'walkway', congestion: 0.5 };
  const noon = parseTime('12:20');                     //multiplier 1.3, so congestion 0.65
  assert.equal(edgeweight(edge, PROFILES.distanceOnly, noon), 100);   //alpha 0 ignores crowds
  assert.ok(Math.abs(edgeweight(edge, PROFILES.standard, noon) - 100 * (1 + 0.5 * 0.65)) < 1e-9);
  assert.ok(Math.abs(edgeweight(edge, PROFILES.wheelchair, noon) - 100 * (1 + 0.8 * 0.65)) < 1e-9);
});

// ---------- routing.js results ----------

test('DT7 distance is the sum of edge lengths along the path', () => {
  const r = findRoute('A', 'C');
  assert.deepEqual(r.path, ['A', 'B', 'C']);
  assert.equal(r.distanceMeters, 840);
  assert.equal(r.distanceMeters, r.edges.reduce((sum, e) => sum + e.length, 0));
});

test('DT8 distance in miles is rounded to 3 decimals', () => {
  //840 / 1609.344 = 0.52195...
  assert.equal(findRoute('A', 'C').distanceMiles, 0.522);
});

test('DT9 walking time uses the profile speed', () => {
  //840 m: 1.4 m/s -> 10 min, 1.2 m/s -> 11.67 min, 1.0 m/s -> 14 min
  assert.equal(findRoute('A', 'C', { profileName: 'distanceOnly' }).estimatedWalkingMinutes, 10);
  assert.equal(findRoute('A', 'C', { profileName: 'standard' }).estimatedWalkingMinutes, 10);
  assert.equal(findRoute('A', 'C', { profileName: 'avoidStairs' }).estimatedWalkingMinutes, 11.7);
  assert.equal(findRoute('A', 'C', { profileName: 'wheelchair' }).estimatedWalkingMinutes, 14);
});

test('DT10 a custom walking speed overrides the profile speed', () => {
  assert.equal(findRoute('A', 'C', { walkingSpeedMps: 2.8 }).estimatedWalkingMinutes, 5);
  assert.equal(findRoute('A', 'C', { profileName: 'wheelchair', walkingSpeedMps: 0.7 }).estimatedWalkingMinutes, 20);
});

test('DT11 crowds raise the weighted cost but not the distance or walking time', () => {
  const busy = createRouteFinder({
    nodes: line.nodes.slice(0, 2),
    edges: [{ from: 'A', to: 'B', length: 840, type: 'walkway', congestion: 0.5 }],
  });
  const quiet = busy('A', 'B', { profileName: 'standard', time: '03:00' });
  const peak = busy('A', 'B', { profileName: 'standard', time: '12:50' });
  //At 12:50 congestion = 0.5 x 1.69 = 0.845, so cost = 840 x (1 + 0.5 x 0.845) = 1194.9.
  assert.equal(peak.weightedCost, 1194.9);
  assert.ok(peak.weightedCost > quiet.weightedCost);
  assert.equal(peak.distanceMeters, 840);
  assert.equal(quiet.distanceMeters, 840);
  assert.equal(peak.estimatedWalkingMinutes, 10);
});

test('DT12 distance-only weighted cost equals the distance', () => {
  const r = findRoute('A', 'C', { profileName: 'distanceOnly', time: '12:50' });
  assert.equal(r.weightedCost, r.distanceMeters);
});

test('DT13 coordinates follow the path, one [lat, lng] per node', () => {
  const r = findRoute('A', 'C');
  assert.deepEqual(r.coordinates, [
    [34.2400, -118.5300],
    [34.2410, -118.5310],
    [34.2420, -118.5320],
  ]);
  //Going back gives the same points in reverse.
  assert.deepEqual(findRoute('C', 'A').coordinates, [...r.coordinates].reverse());
});

test('DT14 distance is rounded to 1 decimal place', () => {
  const odd = createRouteFinder({
    nodes: line.nodes.slice(0, 2),
    edges: [{ from: 'A', to: 'B', length: 123.456, type: 'walkway' }],
  });
  assert.equal(odd('A', 'B').distanceMeters, 123.5);
});

// ---------- Real campus graph ----------

const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (npm run build:graph)';

test('DT15 real CSUN graph: Bookstein Hall to Arbor Grill is 460 m, 5.5 min (README example)', { skip }, async () => {
  const { findRoute: campusRoute } = await import('../src/routing.js');
  const r = campusRoute('bookstein-hall', 'arbor-grill');
  assert.equal(r.found, true);
  assert.equal(r.distanceMeters, 460);
  assert.equal(r.estimatedWalkingMinutes, 5.5);
  assert.equal(r.coordinates.length, r.path.length);
});

test('DT16 real CSUN graph: every building-to-restaurant distance and time adds up', { skip }, async () => {
  const { readFileSync } = await import('node:fs');
  const { findRoute: campusRoute } = await import('../src/routing.js');
  const graph = JSON.parse(readFileSync(campusFile, 'utf8'));
  const buildings = graph.nodes.filter((n) => n.type === 'building');
  const restaurants = graph.nodes.filter((n) => n.type === 'restaurant');
  let checked = 0;
  for (const b of buildings) {
    for (const d of restaurants) {
      const r = campusRoute(b.id, d.id, { profileName: 'standard', time: '12:50' });
      if (!r.found) continue;
      const sum = r.edges.reduce((s, e) => s + e.length, 0);
      assert.ok(Math.abs(r.distanceMeters - sum) <= 0.05, `${b.id} -> ${d.id}: distance`);
      assert.ok(Math.abs(r.estimatedWalkingMinutes - sum / 1.4 / 60) <= 0.05, `${b.id} -> ${d.id}: time`);
      assert.ok(r.weightedCost >= r.distanceMeters - 0.05, `${b.id} -> ${d.id}: crowds never lower the cost`);
      checked++;
    }
  }
  assert.ok(checked > 1000, `only ${checked} routes checked`);
});
