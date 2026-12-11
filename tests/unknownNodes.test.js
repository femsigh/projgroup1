//Unknown and unreachable nodes.
//An unknown node is an ID that isn't in the graph at all: that's a mistake, so the code must throw a clear error.
//An unreachable node is in the graph but no path leads there: that's a normal answer,
//so the code must return found: false instead of throwing or making up a route.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dijkstra, dijkstraArray } from '../src/dijkstra.js';
import { Graph } from '../src/graphAdapter.js';
import { createRouteFinder } from '../src/routing.js';

//Two separate pieces: A-B and C-D, plus LONELY with no edges at all.
const data = {
  nodes: [
    { id: 'A', lat: 34.2400, lng: -118.5300 },
    { id: 'B', lat: 34.2410, lng: -118.5300 },
    { id: 'C', lat: 34.2420, lng: -118.5300 },
    { id: 'D', lat: 34.2430, lng: -118.5300 },
    { id: 'LONELY', lat: 34.2440, lng: -118.5300 },
  ],
  edges: [
    { from: 'A', to: 'B', length: 100, type: 'walkway' },
    { from: 'C', to: 'D', length: 50, type: 'walkway' },
  ],
};
const findRoute = createRouteFinder(data);

//The four checks every "no route" answer from routing.js must pass.
function assertNoRoute(r) {
  assert.equal(r.found, false);
  assert.deepEqual(r.path, []);
  assert.deepEqual(r.coordinates, []);   //nothing to draw on the map
  assert.deepEqual(r.edges, []);
  assert.equal(r.distanceMeters, null);  //null, not 0: 0 would mean "you're already there"
  assert.equal(r.distanceMiles, null);
  assert.equal(r.estimatedWalkingMinutes, null);
  assert.equal(r.weightedCost, null);
  assert.ok(r.stats, 'search stats are still returned');
}

// ---------- Graph adapter ----------

test('UN1 Graph rejects data without nodes and edges arrays', () => {
  assert.throws(() => new Graph(), /nodes and edges arrays/);
  assert.throws(() => new Graph({ nodes: [] }), /nodes and edges arrays/);
  assert.throws(() => new Graph({ edges: [] }), /nodes and edges arrays/);
});

test('UN2 Graph rejects an edge that points to an unknown node', () => {
  assert.throws(
    () => new Graph({ nodes: [{ id: 'A' }], edges: [{ from: 'A', to: 'GHOST', length: 5 }] }),
    /unknown node: A -> GHOST/,
  );
});

test('UN3 Graph rejects duplicate node IDs and bad edge lengths', () => {
  assert.throws(() => new Graph({ nodes: [{ id: 'A' }, { id: 'A' }], edges: [] }), /duplicate node: A/);
  const twoNodes = [{ id: 'A' }, { id: 'B' }];
  assert.throws(() => new Graph({ nodes: twoNodes, edges: [{ from: 'A', to: 'B', length: -1 }] }), /invalid edge length/);
  assert.throws(() => new Graph({ nodes: twoNodes, edges: [{ from: 'A', to: 'B', length: 'far' }] }), /invalid edge length/);
});

test('UN4 Graph lookups: hasNode, getNode and neighbors on unknown IDs', () => {
  const g = new Graph(data);
  assert.equal(g.hasNode('A'), true);
  assert.equal(g.hasNode('Z'), false);
  assert.equal(g.getNode('Z'), undefined);
  assert.throws(() => g.neighbors('Z'), /unknown node: Z/);
  //A node with no edges is known; it just has no neighbors.
  assert.deepEqual(g.neighbors('LONELY'), []);
});

test('UN5 Graph treats numeric and string IDs as the same node', () => {
  //OSM IDs are numbers in the CSV but strings in the app; both must work.
  const g = new Graph({ nodes: [{ id: 1 }, { id: 2 }], edges: [{ from: 1, to: '2', length: 7 }] });
  assert.equal(g.hasNode(1), true);
  assert.equal(g.hasNode('1'), true);
  assert.equal(g.neighbors(2)[0].to, '1');
  assert.equal(dijkstra(g, '1', '2').cost, 7);
});

// ---------- Dijkstra ----------

test('UN6 array Dijkstra also throws on an unknown start or destination', () => {
  const g = new Graph(data);
  assert.throws(() => dijkstraArray(g, 'A', 'Z'), /unknown target node: Z/);
  assert.throws(() => dijkstraArray(g, 'Z', 'A'), /unknown source node: Z/);
});

test('UN7 both Dijkstras report no route to a node with no edges', () => {
  const g = new Graph(data);
  for (const fn of [dijkstra, dijkstraArray]) {
    const r = fn(g, 'A', 'LONELY');
    assert.equal(r.found, false);
    assert.equal(r.cost, Infinity);
    assert.deepEqual(r.path, []);
  }
});

// ---------- routing.js ----------

test('UN8 findRoute throws a clear error for an unknown start or destination', () => {
  assert.throws(() => findRoute('Z', 'A'), /unknown source node: Z/);
  assert.throws(() => findRoute('A', 'Z'), /unknown target node: Z/);
});

test('UN9 findRoute requires both IDs', () => {
  for (const missing of [null, undefined, '', '   ']) {
    assert.throws(() => findRoute(missing, 'A'), /starting node ID is required/);
    assert.throws(() => findRoute('A', missing), /destination node ID is required/);
  }
});

test('UN10 findRoute rejects an unknown profile, bad speed or bad time', () => {
  assert.throws(() => findRoute('A', 'B', { profileName: 'skateboard' }), /Unknown profile: skateboard/);
  for (const speed of [0, -1.4, NaN, Infinity]) {
    assert.throws(() => findRoute('A', 'B', { walkingSpeedMps: speed }), /greater than zero/);
  }
  for (const time of ['25:00', '12:60', 'noon', '']) {
    assert.throws(() => findRoute('A', 'B', { time }), /HH:MM/);
  }
});

test('UN11 findRoute returns a clean "no route" answer for an unreachable destination', () => {
  assertNoRoute(findRoute('A', 'D'));       //different piece of the graph
  assertNoRoute(findRoute('A', 'LONELY'));  //node with no edges
  assertNoRoute(findRoute('LONELY', 'A'));  //starting from the node with no edges
});

test('UN12 unreachable stays unreachable under every profile and time', () => {
  for (const profileName of ['distanceOnly', 'standard', 'avoidStairs', 'wheelchair']) {
    for (const time of ['03:00', '12:50']) {
      assertNoRoute(findRoute('A', 'C', { profileName, time }));
    }
  }
});

// ---------- Real campus graph ----------

const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (npm run build:graph)';

test('UN13 real CSUN graph: unknown building IDs throw', { skip }, async () => {
  const { findRoute: campusRoute } = await import('../src/routing.js');
  assert.throws(() => campusRoute('not-a-building', 'arbor-grill'), /unknown source node/);
  assert.throws(() => campusRoute('bookstein-hall', 'not-a-restaurant'), /unknown target node/);
});
