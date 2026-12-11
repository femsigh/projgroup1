//Tests for the DFS step-free navigator (src/dfs.js).
//DFS must: never use stairs or too-steep slopes, return a real connected path,
//say "no route" when only stairs lead there, and agree with Dijkstra on WHETHER a step-free route exists.
//It does NOT have to find the shortest route, so its distance is only checked to be >= Dijkstra's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stepFreeDFS, stepFreeReachable, isStepFree } from '../src/dfs.js';
import { dijkstra } from '../src/dijkstra.js';
import { Graph } from '../src/graphAdapter.js';
import { PROFILES, accessibilityFactor } from '../src/weights.js';
import { graphFrom, randomGraphData } from './helpers.js';

const EPS = 1e-6;

//Weight = real length, but blocked edges are Infinity: Dijkstra then finds the SHORTEST step-free route.
const stepFreeLength = (edge) =>
  accessibilityFactor(edge, PROFILES.wheelchair) === Infinity ? Infinity : edge.length;

//A DFS route must start and end in the right place, use real edges between
//consecutive nodes, contain no stairs/steep slopes, and have distance = sum of lengths.
function assertValidStepFree(r, source, target) {
  assert.equal(r.found, true);
  assert.equal(r.path[0], source);
  assert.equal(r.path.at(-1), target);
  assert.equal(r.edges.length, r.path.length - 1);
  let sum = 0;
  r.edges.forEach((e, i) => {
    const a = r.path[i], b = r.path[i + 1];
    assert.ok((e.from === a && e.to === b) || (e.from === b && e.to === a), `edge ${e.from}-${e.to} does not join ${a} and ${b}`);
    assert.ok(isStepFree(e), `edge ${e.from}-${e.to} is not step-free`);
    sum += e.length;
  });
  assert.ok(Math.abs(sum - r.distance) < EPS);
  assert.equal(new Set(r.path).size, r.path.length, 'no node visited twice');
}

// ---------- Small hand-built graphs ----------

test('DFS1 detours around stairs', () => {
  const g = graphFrom([['A', 'B', 10, { type: 'stairs' }], ['A', 'C', 15], ['C', 'B', 15]]);
  const r = stepFreeDFS(g, 'A', 'B');
  assert.deepEqual(r.path, ['A', 'C', 'B']);
  assert.equal(r.distance, 30);
  assertValidStepFree(r, 'A', 'B');
});

test('DFS2 no route when stairs are the only way', () => {
  const g = graphFrom([['A', 'B', 10, { type: 'stairs' }], ['B', 'C', 20]]);
  const r = stepFreeDFS(g, 'A', 'C');
  assert.equal(r.found, false);
  assert.deepEqual(r.path, []);
  assert.deepEqual(r.edges, []);
  assert.equal(r.distance, Infinity);
  assert.equal(r.stats.blocked, 1);
});

test('DFS3 blocks slopes over 8.33% but allows exactly 8.33%', () => {
  const steep = graphFrom([['A', 'B', 10, { slopePct: 9 }]]);
  assert.equal(stepFreeDFS(steep, 'A', 'B').found, false);
  const downhill = graphFrom([['A', 'B', 10, { slopePct: -9 }]]);
  assert.equal(stepFreeDFS(downhill, 'A', 'B').found, false);
  const legal = graphFrom([['A', 'B', 10, { slopePct: 8.33 }]]);
  assert.equal(stepFreeDFS(legal, 'A', 'B').found, true);
});

test('DFS4 start = destination is a zero-length route', () => {
  const g = graphFrom([['A', 'B', 4]], ['LONELY']);
  for (const id of ['A', 'LONELY']) {
    const r = stepFreeDFS(g, id, id);
    assert.equal(r.found, true);
    assert.deepEqual(r.path, [id]);
    assert.deepEqual(r.edges, []);
    assert.equal(r.distance, 0);
    assert.equal(r.stats.visited, 1);
  }
});

test('DFS5 unknown nodes and profiles throw clear errors', () => {
  const g = graphFrom([['A', 'B', 4]]);
  assert.throws(() => stepFreeDFS(g, 'Z', 'A'), /unknown source node: Z/);
  assert.throws(() => stepFreeDFS(g, 'A', 'Z'), /unknown target node: Z/);
  assert.throws(() => stepFreeReachable(g, 'Z'), /unknown source node: Z/);
  assert.throws(() => stepFreeDFS(g, 'A', 'B', 'skateboard'), /Unknown profile: skateboard/);
});

test('DFS6 DFS finds A route, not necessarily the shortest', () => {
  //A's first neighbor is C, so DFS goes deep down A-C-D-B (300 m) before trying the direct A-B (50 m).
  const g = graphFrom([['A', 'C', 100], ['C', 'D', 100], ['D', 'B', 100], ['A', 'B', 50]]);
  const dfs = stepFreeDFS(g, 'A', 'B');
  const best = dijkstra(g, 'A', 'B', stepFreeLength);
  assertValidStepFree(dfs, 'A', 'B');
  assert.deepEqual(dfs.path, ['A', 'C', 'D', 'B']);
  assert.equal(dfs.distance, 300);
  assert.equal(best.cost, 50);
});

test('DFS7 the profile can be changed: avoidStairs allows stairs', () => {
  const g = graphFrom([['A', 'B', 10, { type: 'stairs' }]]);
  assert.equal(stepFreeDFS(g, 'A', 'B', 'avoidStairs').found, true);
  assert.equal(stepFreeDFS(g, 'A', 'B', PROFILES.avoidStairs).found, true);
  assert.equal(stepFreeDFS(g, 'A', 'B').found, false);  //default is wheelchair
});

test('DFS8 stepFreeReachable lists every node reachable without stairs', () => {
  //A-B-C flat, C-D stairs, D-E flat, F alone.
  const g = graphFrom([['A', 'B', 1], ['B', 'C', 1], ['C', 'D', 1, { type: 'stairs' }], ['D', 'E', 1]], ['F']);
  assert.deepEqual([...stepFreeReachable(g, 'A')].sort(), ['A', 'B', 'C']);
  assert.deepEqual([...stepFreeReachable(g, 'E')].sort(), ['D', 'E']);
  assert.deepEqual([...stepFreeReachable(g, 'F')], ['F']);
});

// ---------- DFS vs Dijkstra on random graphs ----------

test('DFS9 200 random graphs: DFS and Dijkstra agree on which destinations are reachable', () => {
  let compared = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const V = 2 + (seed % 40);
    const E = Math.floor(V * (0.5 + (seed % 4)));
    const g = new Graph(randomGraphData(V, E, seed));
    const s = `n${seed % V}`;
    const reachable = stepFreeReachable(g, s);
    for (const t of g.nodes.keys()) {
      const dfs = stepFreeDFS(g, s, t);
      const best = dijkstra(g, s, t, stepFreeLength);
      const label = `seed ${seed} ${s}->${t}`;
      assert.equal(dfs.found, best.found, `${label}: found differs`);
      assert.equal(reachable.has(t), best.found, `${label}: reachable set differs`);
      if (dfs.found) {
        assertValidStepFree(dfs, s, t);
        assert.ok(dfs.distance >= best.cost - EPS, `${label}: DFS ${dfs.distance} shorter than Dijkstra ${best.cost}`);
      }
      compared++;
    }
  }
  assert.ok(compared > 3000, `only ${compared} comparisons ran`);
});

// ---------- Real campus graph ----------

const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (npm run build:graph)';

test('DFS10 real CSUN graph: every building/restaurant pair agrees with Dijkstra', { skip }, () => {
  const data = JSON.parse(readFileSync(campusFile, 'utf8'));
  const g = new Graph(data);
  const buildings = data.nodes.filter((n) => n.type === 'building');
  const restaurants = data.nodes.filter((n) => n.type === 'restaurant');
  let found = 0;
  for (const b of buildings) {
    for (const d of restaurants) {
      const dfs = stepFreeDFS(g, b.id, d.id);
      const best = dijkstra(g, b.id, d.id, stepFreeLength);
      assert.equal(dfs.found, best.found, `${b.id} -> ${d.id}`);
      if (dfs.found) {
        assertValidStepFree(dfs, b.id, d.id);
        assert.ok(dfs.distance >= best.cost - EPS);
        found++;
      }
    }
  }
  assert.equal(found, 1200);  //same 1,200 step-free routes the wheelchair Dijkstra finds
});

test('DFS11 real CSUN graph: Sagebrush Hall reaches no restaurant step-free', { skip }, () => {
  const data = JSON.parse(readFileSync(campusFile, 'utf8'));
  const g = new Graph(data);
  const reachable = stepFreeReachable(g, 'sagebrush-hall');
  const restaurants = data.nodes.filter((n) => n.type === 'restaurant');
  assert.ok(restaurants.every((d) => !reachable.has(d.id)));
  //The Bookstein Hall -> Arbor Grill trip is reachable.
  assert.equal(stepFreeDFS(g, 'bookstein-hall', 'arbor-grill').found, true);
});
