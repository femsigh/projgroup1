# OSMnx source data

These files were generated from OpenStreetMap with OSMnx 2.2.0 and form the source dataset for the CSUN pedestrian graph.

| File | Purpose |
| --- | --- |
| `csun_walk_nodes.csv` | Node IDs with latitude and longitude. |
| `csun_walk_edges.csv` | Directed edges with `u`, `v`, `key`, distance, highway type, and name where available. |
| `csun_walk_network.graphml` | Complete directed multigraph, including edge geometry. |
| `csun_walk_network.png` | Visual reference of the downloaded network. |

Do not hand-edit the generated `public/data/csun-walk-graph.json`. Update these source files and run `npm run data:build` instead.

Distance values in the `length` column are meters. OpenStreetMap node IDs are represented as strings in the browser-ready JSON so they remain safe across JavaScript and other systems.

Data © OpenStreetMap contributors.
