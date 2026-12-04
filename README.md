# CSUN Navigator

CSUN Navigator is a React/Vite application that uses Leaflet for its campus map and an OpenStreetMap pedestrian network for shortest-path routing.

## Set up the project

```bash
npm install
npm run dev
```

`npm run dev`, `npm run build`, and `npm test` automatically generate the browser-ready campus graph before running their main command.

## Graph data

The original OSMnx export is preserved in [`data/osm-source`](data/osm-source). It contains:

- `csun_walk_nodes.csv`: OpenStreetMap node IDs and latitude/longitude coordinates.
- `csun_walk_edges.csv`: directed path connections and their weights in meters and miles.
- `csun_walk_network.graphml`: the complete OSMnx directed multigraph.
- `csun_walk_network.png`: a visual reference of the extracted network.

The JavaScript conversion script at [`scripts/build-graph-data.mjs`](scripts/build-graph-data.mjs) produces `public/data/csun-walk-graph.json`. The generated file contains:

- `nodes`: node IDs mapped to `[latitude, longitude]`.
- `edges`: directed edges with distance, OpenStreetMap metadata, and Leaflet-ready route geometry.
- `adjacency`: node IDs mapped to compact `[neighborId, meters, edgeIndex]` entries.

Use the generated JSON in application code instead of parsing GraphML in the browser.

## Loading the graph in React

```js
import { loadCampusGraph } from './lib/campusGraph.js'

const graph = await loadCampusGraph()
```

## Finding a shortest path

```js
import {
  loadCampusGraph,
  routeCoordinates,
  shortestPath,
} from './lib/campusGraph.js'

const graph = await loadCampusGraph()
const result = shortestPath(graph, startNodeId, destinationNodeId)

if (result) {
  const coordinates = routeCoordinates(graph, result.edgeIndices)
  // Pass coordinates to a React Leaflet <Polyline positions={coordinates} />.
}
```

`shortestPath` uses the edge distance in meters as its Dijkstra weight and returns node IDs, edge indices, meters, and miles.

## Commands

```bash
npm run data:build  # Rebuild public/data/csun-walk-graph.json
npm run dev         # Start the local Vite server
npm run build       # Build the production application
npm test            # Validate the graph and routing utility
npm run lint        # Run Oxlint
```

## Current limitation

The graph represents the pedestrian network, but named CSUN buildings have not yet been mapped to their nearest pedestrian nodes. A building/destination lookup should be added before the application exposes building-to-building navigation.

## Attribution

Graph and basemap data: © OpenStreetMap contributors. The application must retain visible OpenStreetMap attribution anywhere the data or tiles are displayed.
