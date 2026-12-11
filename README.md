# CSUN Restaurant Campus Navigator

The CSUN Restaurant Campus Navigator helps students find walking routes from campus buildings to dining spots. Choose a starting building and a route preference to see a recommended destination, its walking distance, its estimated walking time, and the path on the map.

This project was developed for **COMP 482 — Algorithm Design and Analysis** at California State University, Northridge. The frontend uses React, Vite, and Leaflet.

## Run locally

With Node.js 24 and npm installed, open a terminal in the project folder and run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The campus graph is included in the repository. An internet connection is required to load the OpenStreetMap background tiles.

## Try a route

1. Choose **Bookstein Hall** as the starting building.
2. Select **Shortest walk**. The first result should be **Arbor Grill**, a **460 m** walk estimated at **5.5 minutes**.
3. Select another dining spot from the dropdown to compare its route, distance, and estimated walking time.

### Route preferences

| Preference | How it works |
| --- | --- |
| **Shortest walk** | Ranks routes by walking distance in meters. |
| **Avoid crowds (simulated)** | Assigns higher costs to paths with greater modeled pedestrian activity at the selected departure time. |
| **Prefer fewer stairs** | Adds a cost penalty to stair segments while allowing the route to use them. |
| **Exclude stairs** | Blocks mapped stairs and segments with a recorded slope above the profile limit. |

To compare the stair preferences, choose **Sagebrush Hall** and set the departure time to **12:50 PM**. With **Prefer fewer stairs**, the first result is **Arbor Grill**, a **343 m** walk estimated at **4.8 minutes**. With **Exclude stairs**, the app clears the route and reports that no dining spot is reachable from that building in the campus graph.

### Map legend

| Symbol | Meaning |
| --- | --- |
| Red dot | Campus building |
| Orange dot | Dining spot |
| Blue dot | Connection point on the walking network |
| Dashed line | Connection from a building or dining spot to its walkway point |
| Solid blue line | Selected walking route |

## How recommendations work

The campus graph contains **1,812 vertices** and **2,534 undirected edges**, including connections for **63 starting buildings** and **21 dining spots**. For each search, the dining panel calls the routing function once per dining destination. The routing engine uses Dijkstra’s algorithm with a binary min-heap to find a minimum-cost path under the selected preference.

The panel lists reachable destinations in order of their returned route cost and breaks ties alphabetically. Selecting another dining spot reuses the calculated routes. Changing the starting building, route preference, or departure time runs a new search.

The displayed distance is the sum of the segment lengths along the selected path. Estimated walking time uses that distance and the profile’s assumed walking speed. Crowd levels are simulated, and slopes and entrance accessibility are unverified. A no-route result describes reachability within the campus dataset.

## Development setup

### React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

The campus navigator uses `@vitejs/plugin-react`.

### React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

### Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and `oxlint-tsgolint` in your project.

## Testing and project commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm test` | Run automated checks for shortest paths, unknown and unreachable nodes, distance and walking-time calculations, stair avoidance and wheelchair routing, zero-distance trips, and agreement between heap and array Dijkstra. |
| `npm run bench` | Compare heap and array Dijkstra on synthetic grids and the campus graph. Results are written to `bench/results.json`. Timings measure individual routing queries. |
| `npm run build` | Create the production build in `dist/`. |
| `npm run preview` | Serve the production build locally after running `npm run build`. |
| `npm run lint` | Check the source with Oxlint. |
| `npm run build:graph` | Regenerate `src/data/campus-graph.json` from the raw walking-network CSVs and named places. |

## Source guide

| File | Responsibility |
| --- | --- |
| `src/App.jsx` | Displays the campus map, location markers, access connections, and dining panel. |
| `src/DiningRouteControl.jsx` | Handles route preferences, ranks dining results, draws the selected route, and displays the map legend. |
| `src/routing.js` | Connects the routing algorithm to the interface and returns path coordinates, distance, estimated walking time, and weighted cost. |
| `src/weights.js` | Defines walking profiles, accessibility rules, and simulated congestion weights. |
| `src/graphAdapter.js` | Builds adjacency lists for looking up neighboring vertices. |
| `src/dijkstra.js` | Implements heap-based and array-based Dijkstra. |
| `src/minHeap.js` | Implements the binary min-heap used by the routing engine. |
| `scripts/buildGraph.js` | Converts the OSMnx walking-network export and named places into the campus graph. |

## Data attribution

Map and pedestrian-network data © OpenStreetMap contributors. [OpenStreetMap attribution and license](https://www.openstreetmap.org/copyright)

## Team

Citlalli Martinez, Jason Muturi, Lavanya Mahapatra, Annette Ayzman, and Diego Bacigaluppi.
