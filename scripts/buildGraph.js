//walk-network CSVs into the campus-graph


import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
 
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1] }
const NODES = opt('--nodes', 'data/raw/csun_walk_nodes.csv')
const EDGES = opt('--edges', 'data/raw/csun_walk_edges.csv')
const PLACES = opt('--places', 'data/places.json')
const OUT = opt('--out', 'src/data/campus-graph.json')
// Campus boundary, measured from the street edges in the export, plus a small margin.
const BBOX = args.includes('--all') ? null : { south: 34.2350, north: 34.2510, west: -118.5366, east: -118.5225 }
const MAX_SNAP_M = 150
const DEFAULT_CONGESTION = { sidewalk: 0.3, walkway: 0.4, path: 0.2, indoor: 0.3, stairs: 0.4 }//Base crowd level (0 to 1) by path type, until real pedestrian counts replace it
 
//CSV parsing (handles quoted fields such as "['steps', 'footway']")
function parseCSV(text) {
  const rows = []
  let row = [], field = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') q = false
      else field += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  const [head, ...body] = rows
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
}
 
// OSMnx writes merged tags as Python lists: "['steps', 'footway']"
function listVal(s) {
  s = (s || '').trim()
  if (!s || s === 'nan') return []
  if (s.startsWith('[')) return [...s.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2])
  return [s]
}
 
// OSM highway tag -> engine edge type
function edgeType(highway) {
  const h = listVal(highway)
  if (h.includes('steps')) return 'stairs'
  if (h.includes('corridor')) return 'indoor'
  if (h.includes('footway') || h.includes('pedestrian')) return 'walkway'
  if (h.includes('path') || h.includes('track') || h.includes('service')) return 'path'
  return 'sidewalk' // walking along a street: residential, primary, secondary, ...
}
 
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371008.8, r = Math.PI / 180
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
 
const inBox = (p) => !BBOX || (p.lat >= BBOX.south && p.lat <= BBOX.north && p.lng >= BBOX.west && p.lng <= BBOX.east)
 
//nodes are read
const pts = new Map()
for (const r of parseCSV(readFileSync(NODES, 'utf8'))) {
  const p = { id: String(r.osmid), lat: Number(r.latitude), lng: Number(r.longitude) }
  if (Number.isFinite(p.lat) && Number.isFinite(p.lng) && inBox(p)) pts.set(p.id, p)
}
 
//Read edges, drop loops and out-of-bounds, keep the shortest per pair
const rawEdges = parseCSV(readFileSync(EDGES, 'utf8'))
const best = new Map()
let loops = 0, outside = 0
for (const r of rawEdges) {
  const u = String(r.u), v = String(r.v)
  if (u === v) { loops++; continue }
  if (!pts.has(u) || !pts.has(v)) { outside++; continue }
  const length = Number(r.length)
  if (!(length >= 0)) continue
  const key = u < v ? `${u}|${v}` : `${v}|${u}`
  const prev = best.get(key)
  if (!prev || length < prev.length) {
  const type = edgeType(r.highway)
  const e = { from: u, to: v, type, length: Math.round(length * 10) / 10, congestion: DEFAULT_CONGESTION[type] } 
  const name = listVal(r.name)[0]
    if (name) e.name = name
    best.set(key, e)
  }
}
let edges = [...best.values()]
 
// Keep the largest connected piece (clipping can leave fragments) 
const adj = new Map()
for (const e of edges) {
  if (!adj.has(e.from)) adj.set(e.from, [])
  if (!adj.has(e.to)) adj.set(e.to, [])
  adj.get(e.from).push(e.to)
  adj.get(e.to).push(e.from)
}
const seen = new Set()
let biggest = []
for (const start of adj.keys()) {
  if (seen.has(start)) continue
  const comp = [start]
  seen.add(start)
  for (let i = 0; i < comp.length; i++) for (const n of adj.get(comp[i])) if (!seen.has(n)) { seen.add(n); comp.push(n) }
  if (comp.length > biggest.length) biggest = comp
}
const keep = new Set(biggest)
const droppedNodes = adj.size - keep.size
edges = edges.filter((e) => keep.has(e.from))
 
//Name intersections from the streets that meet there
const streets = new Map()
for (const e of edges) {
  for (const id of [e.from, e.to]) {
    if (!streets.has(id)) streets.set(id, { degree: 0, names: new Set() })
    const s = streets.get(id)
    s.degree++
    if (e.name) s.names.add(e.name)
  }
}
const nodes = [...keep].map((id) => {
  const p = pts.get(id)
  const s = streets.get(id)
  const names = [...s.names]
  const isCorner = s.degree >= 3 && names.length >= 2
  return {
    id,
    type: isCorner ? 'intersection' : 'walkway',
    name: isCorner ? names.slice(0, 2).join(' & ') : names[0] ? `On ${names[0]}` : `Path point ${id}`,
    lat: Math.round(p.lat * 1e7) / 1e7,
    lng: Math.round(p.lng * 1e7) / 1e7,
  }
})
 
//named places (buildings, restaurants),appended to the nearest node
let placed = 0
const tooFar = []
if (existsSync(PLACES)) {
  for (const pl of JSON.parse(readFileSync(PLACES, 'utf8'))) {
    let near = null, d = Infinity
    for (const n of nodes) {
      if (n.type === 'building' || n.type === 'restaurant') continue
      const dd = haversine(pl.lat, pl.lng, n.lat, n.lng)
      if (dd < d) { d = dd; near = n }
    }
    if (d > MAX_SNAP_M) { tooFar.push(pl.name); continue }
    nodes.push({ ...pl })
    edges.push({ from: pl.id, to: near.id, type: 'walkway', length: Math.round(d * 10) / 10,
      congestion: DEFAULT_CONGESTION.walkway, nearDining: pl.type === 'restaurant', name: `${pl.name} entrance` })
    placed++
  }
}
 
const out = {
  meta: {
    source: 'OpenStreetMap contributors (ODbL), via OSMnx export; built by scripts/buildGraph.js',
    bbox: BBOX,
    builtAt: new Date().toISOString(),
  },
  nodes,
  edges,
}
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(out))
 
const count = (list, k) => list.reduce((m, x) => ((m[x[k]] = (m[x[k]] || 0) + 1), m), {})
console.log(`Read ${pts.size} nodes in bounds, ${rawEdges.length} edge rows`)
console.log(`Dropped: ${loops} self-loops, ${outside} edges leaving the boundary, ${rawEdges.length - loops - outside - best.size} duplicate directions/parallels, ${droppedNodes} nodes in disconnected fragments`)
console.log(`Wrote ${OUT}: ${nodes.length} nodes ${JSON.stringify(count(nodes, 'type'))}, ${edges.length} edges ${JSON.stringify(count(edges, 'type'))}`)
if (existsSync(PLACES)) console.log(`Places: ${placed} snapped${tooFar.length ? `, too far from any path: ${tooFar.join(', ')}` : ''}`)
