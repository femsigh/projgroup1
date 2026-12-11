# What this project is and how it works

## In one sentence

This is the **CSUN Restaurant Campus Navigator**, a group project for **COMP 482 (Algorithm Design and Analysis)** at Cal State Northridge. It's a web map of the CSUN campus where you pick a building, and it uses **Dijkstra's shortest-path algorithm** to find walking routes to the 21 dining spots on campus. It then ranks the spots and draws the best route on the map.

The map is the user-facing part. The graded core is the algorithm work: a binary-heap Dijkstra, a slower array version to compare it against, tests that show both are correct, and a benchmark that shows how fast each one runs.

---

## The big picture

```
 OpenStreetMap data (CSV)        Buildings & restaurants
 data/raw/*.csv                  data/places.json
            \                         /
             \                       /
          scripts/buildGraph.js   (npm run build:graph)
                        |
                        v
          src/data/campus-graph.json   ← the campus as a graph
                        |
     +------------------+---------------------+
     |                                        |
  Algorithm layer                         Web app (React + Leaflet)
  graphAdapter.js  → adjacency lists      App.jsx               → map + markers
  minHeap.js       → priority queue       DiningRouteControl.jsx → side panel
  dijkstra.js      → shortest path                 |
  weights.js       → edge cost rules               |
  routing.js       → friendly API  <---------------+
     |
  tests/  (correctness)      bench/  (speed: heap vs array)
```

---

## 1. The data: turning campus into a graph

To run Dijkstra, the campus has to be a **graph**: points (vertices) connected by walkable segments (edges).

- **`data/raw/csun_walk_nodes.csv`** (~3,160 rows) and **`data/raw/csun_walk_edges.csv`** (~9,100 rows) are an export of the pedestrian network around CSUN from OpenStreetMap, made with the Python tool OSMnx. Each edge has a length in meters and an OSM `highway` tag (footway, steps, residential, and so on).
- **`data/places.json`** is a hand-made list of named places: **63 buildings** (Bookstein Hall, Sagebrush Hall, ...) and **21 restaurants** (Arbor Grill, Panda Express, Freudian Sip locations, Matador Mercado locations, ...), each with a latitude and longitude.

**`scripts/buildGraph.js`** combines these into **`src/data/campus-graph.json`** with these steps:

1. Parses the CSVs, including OSMnx's Python-style list fields like `"['steps', 'footway']"`.
2. Keeps only points inside a bounding box around campus.
3. Removes self-loops and duplicate edges. When two edges join the same pair of points, it keeps the shorter one.
4. Gives each edge a **type**: `stairs`, `indoor`, `walkway`, `path`, or `sidewalk`. Each type gets a default **congestion** level from 0 to 1, a placeholder until real foot-traffic data exists.
5. Keeps only the **largest connected component**. Clipping to the box can leave small disconnected pieces.
6. Names intersections after the streets that meet there.
7. **Snaps** each building and restaurant to its nearest walkway point, if that point is within 150 m, and adds a connecting edge. Restaurant edges are marked `nearDining: true`, which raises their crowd level at lunchtime.

**Result:** 1,812 vertices (1,661 walkway, 67 intersection, 63 building, 21 restaurant) and 2,534 undirected edges (1,402 walkway, 701 path, 375 sidewalk, 55 stairs, 1 indoor).

---

## 2. The algorithm layer (`src/`)

### `graphAdapter.js`: the Graph class
Loads the JSON into a `Map` of nodes and an **adjacency list** for each node. Every edge is added in both directions because people can walk a path either way. It also validates the input: duplicate nodes, edges that point to unknown nodes, and negative lengths all throw errors.

### `minHeap.js`: a binary min-heap
A priority queue written from scratch with two parallel arrays (keys and values). `push` sifts the new entry up and `pop` sifts down, so both take **O(log n)** time. Dijkstra uses it to find the closest unvisited vertex quickly.

### `dijkstra.js`: two versions of Dijkstra
| Function | How it picks the next vertex | Time complexity |
|---|---|---|
| `dijkstra()` | Pops from the min-heap ("lazy deletion": stale heap entries are skipped once their node is settled) | **O((V + E) log V)** |
| `dijkstraArray()` | Scans every vertex to find the smallest distance | **O(V²)** |

Both versions:
- stop early when the target is settled,
- skip edges whose weight is `Infinity` (the edge is blocked),
- throw an error on negative or invalid weights, because Dijkstra is only correct when no weight is negative,
- rebuild the path by following `prev` pointers back from the target,
- return `{found, cost, path, edges, stats}`, where `stats` counts visited nodes, relaxations, and heap pushes.

If you call `dijkstra()` without a target, it returns the distance to every node instead.

### `weights.js`: what a route "costs"
This file turns distance, crowds, and accessibility into a **single edge weight**:

```
w(e) = length(e) × (1 + α × congestion(e, time)) × accessibility(e, profile)
```

- **Congestion** = the edge's base level × an hourly multiplier (quiet at night, busiest around 12–1 PM). It goes up ×1.3 during class-change windows (:50–:05 past the hour) and ×1.4 near restaurants from 11 AM to 1:59 PM. The result is capped at 1. All of this is **simulated**, not measured.
- **Accessibility**: a stairs edge is multiplied by the profile's stair factor, which can be `Infinity` to block it. Other edges get a slope penalty, and an edge steeper than the profile's limit is blocked. The wheelchair limit is the ADA ramp maximum of 8.33%.

There are four **profiles**, and each one appears in the UI under a friendlier name:

| Code name | UI label | α (crowd sensitivity) | Stairs | Walking speed |
|---|---|---|---|---|
| `distanceOnly` | Shortest walk | 0 | normal | 1.4 m/s |
| `standard` | Avoid crowds (simulated) | 0.5 | normal | 1.4 m/s |
| `avoidStairs` | Prefer fewer stairs | 0.5 | ×4 penalty | 1.2 m/s |
| `wheelchair` | Exclude stairs | 0.8 | blocked | 1.0 m/s |

### `routing.js`: the API the UI calls
`findRoute(startId, destinationId, {profileName, time})` builds the weight function, runs the heap Dijkstra, and returns what the map needs:
- `coordinates`: the `[lat, lng]` points to draw,
- `distanceMeters` / `distanceMiles`: the **real** walked distance, which is the sum of edge lengths and not the weighted cost,
- `estimatedWalkingMinutes`: the distance divided by the profile's walking speed,
- `weightedCost`: the value used for ranking.

---

## 3. The web app

Built with **React 19 + Vite + Leaflet (react-leaflet)**, on OpenStreetMap map tiles.

- **`main.jsx`** mounts the app, and **`index.html`** / **`index.css`** make the map fill the screen.
- **`App.jsx`** draws the campus map centered on CSUN with:
  - red dots for buildings and orange dots for restaurants,
  - blue dots for the walkway point each place is snapped to,
  - dashed lines from each place to its walkway point.
- **`DiningRouteControl.jsx`** is the panel in the top-right corner:
  1. Pick a **starting building**, a **route preference**, and, for any profile except "Shortest walk", a **departure time**.
  2. The panel calls `findRoute` **once for each of the 21 restaurants** and keeps the reachable ones. It sorts them by weighted cost, breaking ties alphabetically.
  3. The best one is selected by default. You can pick another from the dropdown, which reuses the cached results (`useMemo`).
  4. The route is drawn as a solid blue line, and the map zooms to fit it while leaving room for the panel.
  5. It shows distance and estimated minutes, or "No dining spots are reachable" if every route is blocked.

**Example from the README:** from Bookstein Hall with "Shortest walk", the top result is Arbor Grill, 460 m, about 5.5 min. From Sagebrush Hall with "Exclude stairs", **no** restaurant is reachable. With stairs blocked, the walkways Sagebrush Hall can still reach don't connect to any restaurant in the campus data.

---

## 4. Proving it's correct: `tests/`

The tests run with Node's built-in test runner (`npm test`). **`helpers.js`** provides a small graph builder, a seeded random number generator (`mulberry32`) so every run uses the same "random" graphs, a random graph generator, and `assertValidPath`. That helper checks that a returned path is real: consecutive nodes are actually connected, and the edge weights add up to the reported cost.

| File | What it checks |
|---|---|
| `shortestPath.test.js` (SP1–SP12) | A textbook example worked by hand (A→E costs 11 via A-C-B-D-E); a cheaper path with more hops beats a direct edge; routes work in both directions; unreachable targets return `found: false`; the wheelchair profile detours around stairs and steep slopes; crowds at 12:50 push the route onto a quieter path; zero-length edges are allowed; negative weights and unknown nodes throw errors. |
| `sameStartDestination.test.js` (SS1–SS6) | Start = destination gives cost 0, a one-node path, and no edges, for both algorithms and all profiles, even for an isolated node and on the real campus graph through `routing.js`. |
| `heapVsArray.test.js` (HA1–HA4) | The heap and array versions **agree** on the textbook graph, on 200 random graphs (more than 3,000 comparisons across all profiles and times), and on 400 random trips across the real CSUN graph. |

---

## 5. Proving it's fast: `bench/`

`npm run bench` times both algorithms on the same random trips (50 per graph, 5 warm-up runs first) on fake grid "campuses" of about 100, 1,000, and 10,000 nodes, and on the real CSUN graph. It writes the results to **`bench/results.json`**. The saved results (Node v24.12.0):

| Graph | Nodes | Heap median | Array median | Heap is faster by | Cost mismatches |
|---|---:|---:|---:|---:|---:|
| Grid ~100 | 100 | 0.028 ms | 0.031 ms | 1.1× | 0 |
| Grid ~1,000 | 1,024 | 0.21 ms | 0.78 ms | 3.6× | 0 |
| Grid ~10,000 | 10,000 | 1.7 ms | 65.7 ms* | **38×** | 0 |
| CSUN campus | 1,812 | 0.25 ms | 2.6 ms | **10×** | 0 |

\*Only 10 trips at this size, because O(V²) gets slow.

This is the main result for the report. On tiny graphs the two versions run at about the same speed. As the graph grows, the heap version pulls far ahead, just as O((V+E) log V) vs. O(V²) predicts. Both versions always return the same costs.

---

## 6. Everything else

| File | Purpose |
|---|---|
| `package.json` | Scripts: `dev`, `build`, `preview`, `lint`, `test`, `bench`, `build:graph` |
| `vite.config.js` | Standard Vite + React plugin setup |
| `.oxlintrc.json` | Linter config (Oxlint) |
| `public/`, `src/assets/` | Favicon and leftover images from the Vite template (`hero.png`, `react.svg`, `vite.svg` aren't used by the app) |
| `README.md` | User guide: how to run it, example routes, map legend, team list |

**How to run:** `npm ci` then `npm run dev` (needs Node.js 24 and internet access for the map tiles).

---

## 7. How the project developed (git history)

1. Set up Vite + Leaflet with an early routing engine.
2. Built heap vs. non-heap Dijkstra.
3. Added congestion that changes with the time of day.
4. Added CSUN buildings and restaurants to the graph.
5. Revised the routing code.
6. Added the automated tests, then rebuilt the graph with places.
7. Added the benchmark, default congestion values, and the `build:graph` script.
8. Connected the dining panel to the routing API.
9. Revised the README.

Work came in through pull requests on a shared GitHub repo (`femsigh/...` branches). The team is Citlalli Martinez, Jason Muturi, Lavanya Mahapatra, Annette Ayzman, and Diego Bacigaluppi.

---

## 8. Things worth knowing

- **Simulated data:** crowd levels are made up from the edge type and the time of day. Slopes are **not in the graph at all**: `buildGraph.js` never sets `slopePct`. The slope rules therefore only affect the test graphs, and on the real campus "Exclude stairs" just means "no stairs."
- **Small inconsistencies** that don't break anything:
  - In `weights.js`, the `standard` profile's `label` is `'shortest distance'`. It should probably be something like "Standard" or "Avoid crowds". The UI uses its own labels, so users never see it.
  - The `TODO` at the end of `weights.js` ("crowds slow down ppl") is unfinished: walking time ignores congestion.
  - `dijkstra()` builds its return object inline instead of reusing the `results()` helper that `dijkstraArray()` uses.
  - The README's "Development setup" section is still the Vite template text.
- **Performance in the UI:** each search runs 21 separate Dijkstra calls, one per restaurant. Running one Dijkstra from the building with no target (which the code already supports) would get every distance in a single pass. At this graph size it's fast either way, under a millisecond per call.
