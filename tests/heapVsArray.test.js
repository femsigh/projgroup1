//dijkstra() picks the next node with a binary heap; dijkstraArray() scans every node instead.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dijkstra, dijkstraArray } from '../src/dijkstra.js';
import { makeWeightFn, PROFILES } from '../src/weights.js';
import { Graph } from '../src/graphAdapter.js';
import { graphFrom, randomGraphData, assertValidPath, mulberry32 } from './helpers.js';

//this is for how close two costs must be to count as equal.
const EPS = 1e-6;


function assertAgree(g, s, t, w, label) {
  const heap = dijkstra(g, s, t, w);
  const arr = dijkstraArray(g, s, t, w);

  assert.equal(heap.found, arr.found, `${label}: found differs`);

// If there's no route, both costs must be Infinity; nothing more to check.
  if (!heap.found) {
    assert.equal(arr.cost, Infinity, `${label}: array cost should be Infinity`);
    return;
  }

  assert.ok(Math.abs(heap.cost - arr.cost) < EPS, `${label}: heap ${heap.cost} != array ${arr.cost}`);
  assertValidPath(heap, s, t, w);
  assertValidPath(arr, s, t, w);
}

test('HA1 textbook graph: both return cost 11 and the same path', () => {
  // The hand-worked graph from shortestPath.test.js. It has only one
  // cheapest route, so here the paths must match exactly too.
  const g = graphFrom([['A', 'B', 4], ['A', 'C', 2], ['C', 'B', 1], ['B', 'D', 5], ['C', 'D', 8], ['D', 'E', 3]]);
  const heap = dijkstra(g, 'A', 'E'), arr = dijkstraArray(g, 'A', 'E');
  assert.equal(heap.cost, 11);
  assert.equal(arr.cost, 11);
  assert.deepEqual(arr.path, heap.path);
});

test('HA2 both report "no route" for an unreachable destination', () => {
  // A-B and C-D are separate pieces, so A can't reach D.
  const g = graphFrom([['A', 'B', 3], ['C', 'D', 1]]);
  assert.equal(dijkstra(g, 'A', 'D').found, false);
  assert.equal(dijkstraArray(g, 'A', 'D').found, false);
});

test('HA3 200 random graphs, every destination, all four profiles', () => {
  const profiles = Object.keys(PROFILES); // ['distanceOnly', 'standard', 'avoidStairs', 'wheelchair']
  let compared = 0;

  for (let seed = 1; seed <= 200; seed++) {
    const V = 2 + (seed % 40); //  V  (nodes) cycles from 2 to 41
    const E = Math.floor(V * (0.5 + (seed % 4))); // E (edges) is 0.5x to 3.5x the number of nodes, from sparse to dense.
    const g = new Graph(randomGraphData(V, E, seed));

    //Rotate through the 4 profiles, adn through diff times of the day:
    // the hour cycles 0-23, and odd seeds use :55 (a class change, extra
    // crowding) while even seeds use :20.
    const profile = profiles[seed % profiles.length];
    const w = makeWeightFn(profile, `${seed % 24}:${seed % 2 ? '55' : '20'}`);
    const s = `n${seed % V}`; //pick a start node 
    //then compare both versions to every node in graph inlcuding start and unreachable nodes
    for (const t of g.nodes.keys()) {
      assertAgree(g, s, t, w, `seed ${seed} ${profile} ${s}->${t}`);
      compared++;
    }
  }
  assert.ok(compared > 3000, `only ${compared} comparisons ran`);
});

//The ream campus graph is a generated file.
//skip test  if it hasn't been built
const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (node scripts/buildGraph.js)';

test('HA4 real CSUN graph: 100 random trips per profile agree', { skip }, () => {
    // Load the real OpenStreetMap graph the app uses.
  const g = new Graph(JSON.parse(readFileSync(campusFile, 'utf8')));
  const ids = [...g.nodes.keys()];

  // Seeded so the same 400 trips are tested every run.
  const rand = mulberry32(2026);
  for (const profile of Object.keys(PROFILES)) {
    const w = makeWeightFn(profile, '12:50');
    for (let i = 0; i < 100; i++) {
      // Pick a random start and destination on campus.
      const s = ids[Math.floor(rand() * ids.length)];
      const t = ids[Math.floor(rand() * ids.length)];
      assertAgree(g, s, t, w, `${profile} ${s}->${t}`);
    }
  }
});