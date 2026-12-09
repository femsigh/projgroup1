//If someone picks the same place as the start and destination, the answ is just a zero-length trip of cost 0 no edges to walk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dijkstra, dijkstraArray } from '../src/dijkstra.js';
import { makeWeightFn, PROFILES } from '../src/weights.js';
import { graphFrom } from './helpers.js';

// The four checks every zero-length trip must pass. id is the node the trip
// starts and ends at.
function assertZeroTrip(r, id) {
  assert.equal(r.found, true);      // a route exists (you're already there)
  assert.equal(r.cost, 0);          // and it costs nothing
  assert.deepEqual(r.path, [id]);   // the path is just the one node
  assert.deepEqual(r.edges, []);    // with no edges walked
}


const g = graphFrom([['A', 'B', 4], ['A', 'C', 2], ['C', 'B', 1]], ['LONELY']);

test('SS1 heap Dijkstra: start = destination gives cost 0 and path [A]', () => {
  assertZeroTrip(dijkstra(g, 'A', 'A'), 'A');
});

test('SS2 array Dijkstra: start = destination gives cost 0 and path [A]', () => {
  assertZeroTrip(dijkstraArray(g, 'A', 'A'), 'A');
});


test('SS3 every profile at busy and quiet times still gives a zero trip', () => {
    for (const profile of Object.keys(PROFILES)) {
    for (const time of ['03:00', '12:50']) {
      const w = makeWeightFn(profile, time);
      assertZeroTrip(dijkstra(g, 'B', 'B', w), 'B');
      assertZeroTrip(dijkstraArray(g, 'B', 'B', w), 'B');
    }
  }
});

test('SS4 a node with no edges can still route to itself', () => {
    assertZeroTrip(dijkstra(g, 'LONELY', 'LONELY'), 'LONELY');
  assertZeroTrip(dijkstraArray(g, 'LONELY', 'LONELY'), 'LONELY');
});

test('SS5 the search stops right away: only the start node is visited', () => {
    assert.equal(dijkstra(g, 'A', 'A').stats.visited, 1);
  assert.equal(dijkstraArray(g, 'A', 'A').stats.visited, 1);
});

//test uses the real campus graph.If it hasn't been built yet, skip test
const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
const skip = existsSync(campusFile) ? false : 'build src/data/campus-graph.json first (node scripts/buildGraph.js)';

test('SS6 routing.js on the real graph: 0 m, 0 min, one coordinate', { skip }, async () => {
  // routing.js loads campus-graph.json as soon as it's imported, so it's
  // imported here, inside the test, rather than at the top of the file.
  // That way the other tests still run when the file is missing.
  const { findRoute } = await import('../src/routing.js');
  const { readFileSync } = await import('node:fs');

  // Use the first node in the real graph as both start and destination.
  const id = JSON.parse(readFileSync(campusFile, 'utf8')).nodes[0].id;
  const r = findRoute(id, id, { profileName: 'wheelchair', time: '12:50' });

  // findRoute adds its own fields on top of Dijkstra's result; all of them
  // must be zero for a zero-length trip.
  assert.equal(r.found, true);
  assert.equal(r.distanceMeters, 0);
  assert.equal(r.distanceMiles, 0);
  assert.equal(r.estimatedWalkingMinutes, 0);
  assert.equal(r.weightedCost, 0);
  assert.deepEqual(r.path, [id]);
  // One node means one map point to draw (a marker, not a line).
  assert.equal(r.coordinates.length, 1);
});
