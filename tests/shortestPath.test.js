//each test builds a small graph where the right answ can be wokred out by hand
//runs dijkstra and checks the result matches
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dijkstra } from '../src/dijkstra.js';
import { makeWeightFn } from '../src/weights.js';
import { graphFrom, assertValidPath } from './helpers.js';

const byLength = (e) =>e.length;
const textbook = () => graphFrom([
  ['A', 'B', 4], ['A', 'C', 2], ['C', 'B', 1], ['B', 'D', 5], ['C', 'D', 8], ['D', 'E', 3],
]);

test('SP1 textbook graph: A to E costs 11 along A-C-B-D-E', () => {
  const r = dijkstra(textbook(), 'A', 'E');
  assert.equal(r.found, true);   //a route exists
  assert.equal(r.cost, 11);      //the hand-worked cost
  assert.deepEqual(r.path, ['A', 'C', 'B', 'D', 'E']);//deepEqual compares arrays item by item; plain equal would only check
  // Also check the path itself is real and its edges add up to 11.
  assertValidPath(r, 'A', 'E', byLength);// whether they are the same array object.
});

test('SP2 costs from A to every node match the hand-worked table', () => {
    const { dist } = dijkstra(textbook(), 'A');
  assert.deepEqual(Object.fromEntries(dist), { A: 0, C: 2, B: 3, D: 8, E: 11 });
});

test('SP3 a longer path with more hops beats a short direct edge when it is cheaper', () => {
  //Direct X-Y costs 10. Going around, X-P-Q-Y costs 3 + 3 + 3 = 9.
  //Dijkstra must pick the cheaper route, not the one with fewer steps.
  const g = graphFrom([['X', 'Y', 10], ['X', 'P', 3], ['P', 'Q', 3], ['Q', 'Y', 3]]);
  const r = dijkstra(g, 'X', 'Y');
  assert.equal(r.cost, 9);
  assert.deepEqual(r.path, ['X', 'P', 'Q', 'Y']);
});

test('SP4 edges work in both directions', () => {
  //Campus paths are two-way, so E to A must cost the same as A to E,
  //along the same nodes in reverse order.
  const g = textbook();
  const there = dijkstra(g, 'A', 'E');
  const back = dijkstra(g, 'E', 'A');
  assert.equal(back.cost, there.cost);
  // [...there.path] copies the array first, because reverse() changes the
  //array it's called on.
  assert.deepEqual(back.path, [...there.path].reverse());
});

test('SP5 unreachable destination: found is false, cost is Infinity, path is empty', () => {
  
  const g = graphFrom([['A', 'B', 3], ['C', 'D', 1]]); //Two separate pieces: A-B and C-D, with nothing joining them.
  const r = dijkstra(g, 'A', 'D'); //There is no way from A to D, so Dijkstra must say so cleanly
  assert.equal(r.found, false); //instead of crashing or returning a made-up route.
  assert.equal(r.cost, Infinity);
  assert.deepEqual(r.path, []);
  assert.deepEqual(r.edges, []);
});

test('SP6 wheelchair profile detours around stairs; distance-only takes them', () => {
    const g = graphFrom([['A', 'B', 10, { type: 'stairs' }], ['A', 'C', 15], ['C', 'B', 15]]);
  const walk = dijkstra(g, 'A', 'B', makeWeightFn('distanceOnly'));
  const wheel = dijkstra(g, 'A', 'B', makeWeightFn('wheelchair', '03:00'));
  assert.deepEqual(walk.path, ['A', 'B']);
  assert.deepEqual(wheel.path, ['A', 'C', 'B']);
  //every() is true only if no edge on the wheelchair route is stairs.
  assert.ok(wheel.edges.every((e) => e.type !== 'stairs'));
});

test('SP7 wheelchair: no route when stairs are the only way', () => {
  //The only connection is stairs, so a wheelchair can't get there at all.
  //The right answer is "no route", not a route that uses the stairs.
  const g = graphFrom([['A', 'B', 10, { type: 'stairs' }]]);
  assert.equal(dijkstra(g, 'A', 'B', makeWeightFn('wheelchair')).found, false);
});

test('SP8 wheelchair avoids a slope steeper than 8.33%', () => {
  const g = graphFrom([['A', 'B', 10, { slopePct: 9 }], ['A', 'C', 20], ['C', 'B', 20]]); // A-B is short (10 m) but 9% steep, over the ADA ramp limit of 8.33%.
  const r = dijkstra(g, 'A', 'B', makeWeightFn('wheelchair', '03:00')); //The wheelchair route must go the long, flat way: A-C-B (40 m).
  assert.deepEqual(r.path, ['A', 'C', 'B']);
});

test('SP9 crowds at 12:50 can push the route onto a quieter path', () => {
    // A-B is 100 m and very busy (congestion 1.0)
     const g = graphFrom([['A', 'B', 100, { congestion: 1 }], ['A', 'C', 55, { congestion: 0 }], ['C', 'B', 55, { congestion: 0 }]]);
  const early = dijkstra(g, 'A', 'B', makeWeightFn('standard', '03:00')); //At 03:00 crowds are near zero, so A-B is shorter.
  const peak = dijkstra(g, 'A', 'B', makeWeightFn('standard', '12:50')); //// At 12:50 (lunch class change) A-B's weight grows by up to 50% for the stndrd profile
  assert.deepEqual(early.path, ['A', 'B']);
  assert.deepEqual(peak.path, ['A', 'C', 'B']);
});

test('SP10 zero-length edges are allowed', () => {
  //Real data has a few zero-length segments (two points at the same spot).
  //A-B-C costs 0 + 0 = 0, cheaper than the direct A-C at 1.
  const g = graphFrom([['A', 'B', 0], ['B', 'C', 0], ['A', 'C', 1]]);
  assert.equal(dijkstra(g, 'A', 'C').cost, 0);
});

// Dijkstra gives wrong answs with negative weights, so the code must
  //stop with an error instead. The weight function here returns -1 for every edge. assert.throws passes only if the code inside throws, and
  //the regular expression /non-negative/ checks the error message.
test('SP11 a negative weight is rejected', () => {
    assert.throws(() => dijkstra(textbook(), 'A', 'E', () => -1), /non-negative/);
});

test('SP12 unknown start or destination throws a clear error', () => {
    assert.throws(() => dijkstra(textbook(), 'A', 'Z'), /unknown target node: Z/); // Z isn't in the graph an error msg should appear
  assert.throws(() => dijkstra(textbook(), 'Z', 'A'), /unknown source node: Z/);
});
