//Runtime measurements and the heap vs array comparison
//run from project root: npm run bench
//For each graph size it runs the same random trips through both versions of Dijkstra and reports how long they took and how many nodes they visited.
//Results print as a Markdown table (paste it into the report) and are savedto bench/results.json.

import {existsSync, readFileSync,writeFileSync} from 'node:fs';
import { Graph } from '../src/graphAdapter.js';
import { dijkstra, dijkstraArray } from '../src/dijkstra.js';
import { makeWeightFn } from '../src/weights.js';
import { mulberry32 } from '../tests/helpers.js';

const TRIPS = 50;        //random trips timed per graph
const WARMUP = 5;        //untimed trips first, so Node has compiled the code
const PROFILE = 'standard';
const TIME = '12:50';    //busiest time: lunch plus a class change

//So it runs only up to 10,000 nodes, and only 10 trips at that size.
const ARRAY_MAX_NODES = 10000;//The array version is O(V^2): at 100,000 nodes one trip would take minutes
const ARRAY_TRIPS_AT_MAX = 10;//So it runs only up to 10,000 nodes, and only 10 trips at that size

//gridCampus builds a fake map similar to csun campus for the benchmark to time dijkstra on a grid
//squared off grid of junctions and walkways.
function gridCampus(size, seed) {
  const side = Math.round(Math.sqrt(size));
  const rand = mulberry32(seed);
  const id = (r, c) => `g${r}_${c}`;
  const nodes = [];
  const edges = [];
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) nodes.push({ id: id(r, c), lat: 34.24 + r * 0.00045, lng: -118.53 + c * 0.00054 });
  }
  const link = (a, b, straight) => edges.push({
    from: a,
    to: b,
    length: Math.round(straight * (1 + rand() * 0.5) * 10) / 10,
    type: rand() < 0.05 ? 'stairs' : 'walkway',
    congestion: Math.round(rand() * 100) / 100,
    slopePct: rand() < 0.15 ? Math.round(rand() * 120) / 10 : 0,
  });
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      if (c + 1 < side) link(id(r, c), id(r, c + 1), 50);
      if (r + 1 < side) link(id(r, c), id(r + 1, c), 50);
      if (r + 1 < side && c + 1 < side && rand() < 0.1) link(id(r, c), id(r + 1, c + 1), 70.7);
    }
  }
  return { nodes, edges };
}

// Current time in milliseconds, precise to well under a microsecond
const now = () => Number(process.hrtime.bigint()) / 1e6;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];// Middle value, and the value 95% of trips were faster than
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.95))];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
 
// Time one version of Dijkstra over a list of trips.
function timeTrips(fn, g, trips, w) {
  for (const [s, t] of trips.slice(0, WARMUP)) fn(g, s, t, w); // warm-up, not timed
  const times = [], visited = [], costs = [];
  for (const [s, t] of trips) {
    const start = now();
    const r = fn(g, s, t, w);
    times.push(now() - start);
    visited.push(r.stats.visited);
    costs.push(r.cost);
  }
  return { trips: trips.length, medianMs: median(times), p95Ms: p95(times), meanVisited: mean(visited), costs };
}
 
// Pick random start/destination pairs from the graph's nodes.
function randomTrips(g, n, seed) {
  const ids = [...g.nodes.keys()];
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => [ids[Math.floor(rand() * ids.length)], ids[Math.floor(rand() * ids.length)]]);
}

//The graphs to measure include 3 fake sizes also the real campus
const graphs = [100, 1000, 10000].map((size) => ({ name: `Grid ~${size.toLocaleString()}`, data: gridCampus(size, 42) }));
const campusFile = new URL('../src/data/campus-graph.json', import.meta.url);
if (existsSync(campusFile)) {
  graphs.push({ name: 'CSUN campus', data: JSON.parse(readFileSync(campusFile, 'utf8')) });
}
 
const w = makeWeightFn(PROFILE, TIME);
const results = [];
 
for (const { name, data } of graphs) {
  const g = new Graph(data);
  const nodes = g.nodes.size;
  const edges = data.edges.length;
  const trips = randomTrips(g, TRIPS, nodes);
 
  const heap = timeTrips(dijkstra, g, trips, w);
 
  let arr = null;
  let mismatches = 0;
  if (nodes <= ARRAY_MAX_NODES) {
    const arrTrips = nodes >= ARRAY_MAX_NODES ? trips.slice(0, ARRAY_TRIPS_AT_MAX) : trips;
    arr = timeTrips(dijkstraArray, g, arrTrips, w);
    // Same trips, so the costs must match; count any that don't.
    arr.costs.forEach((c, i) => { if (Math.abs(c - heap.costs[i]) > 1e-6 && !(c === Infinity && heap.costs[i] === Infinity)) mismatches++; });
  }
 
  delete heap.costs;
  if (arr) delete arr.costs;
  results.push({ name, nodes, edges, heap, array: arr, speedup: arr ? arr.medianMs / heap.medianMs : null, mismatches });
  console.error(`done: ${name}`);
}
 
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify({ date: new Date().toISOString(), node: process.version, profile: PROFILE, time: TIME, results }, null, 2));

//print the table 
const ms = (x) => (x < 0.01 ? x.toFixed(4) : x < 1 ? x.toFixed(3) : x.toFixed(1));
console.log(`\nDijkstra runtime, ${TRIPS} random trips per graph, profile "${PROFILE}" at ${TIME} (Node ${process.version})\n`);
console.log('| Graph | Nodes | Edges | Heap median ms | Heap p95 ms | Array median ms | Array p95 ms | Array ÷ heap | Nodes visited (mean) | Cost mismatches |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of results) {
  const a = r.array;
  console.log(`| ${r.name} | ${r.nodes.toLocaleString()} | ${r.edges.toLocaleString()} | ${ms(r.heap.medianMs)} | ${ms(r.heap.p95Ms)} | ${a ? ms(a.medianMs) + (a.trips < TRIPS ? ` (${a.trips} trips)` : '') : '-'} | ${a ? ms(a.p95Ms) : '-'} | ${r.speedup ? r.speedup.toFixed(1) + '×' : '-'} | ${Math.round(r.heap.meanVisited).toLocaleString()} | ${a ? r.mismatches : '-'} |`);
}