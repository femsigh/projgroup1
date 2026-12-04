import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDirectory = resolve(projectRoot, 'data', 'osm-source')
const outputPath = resolve(projectRoot, 'public', 'data', 'csun-walk-graph.json')

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]

    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        field += character
      }
    } else if (character === '"') {
      quoted = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''))
      rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''))
    rows.push(row)
  }

  const headers = rows.shift()
  return rows
    .filter((values) => values.some((value) => value !== ''))
    .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])))
}

function parseLineString(value) {
  const match = /^LINESTRING \((.+)\)$/.exec(value)
  if (!match) return null

  return match[1].split(', ').map((coordinate) => {
    const [longitude, latitude] = coordinate.split(' ').map(Number)
    return [latitude, longitude]
  })
}

function extractGeometryByEdge(graphml) {
  const geometryByEdge = new Map()
  const edgePattern = /<edge source="([^"]+)" target="([^"]+)" id="([^"]+)">([\s\S]*?)<\/edge>/g

  for (const match of graphml.matchAll(edgePattern)) {
    const [, source, target, key, body] = match
    const geometryMatch = /<data key="d16">([^<]+)<\/data>/.exec(body)
    if (!geometryMatch) continue

    const geometry = parseLineString(geometryMatch[1])
    if (geometry) geometryByEdge.set(`${source}|${target}|${key}`, geometry)
  }

  return geometryByEdge
}

const [nodesCsv, edgesCsv, graphml] = await Promise.all([
  readFile(resolve(sourceDirectory, 'csun_walk_nodes.csv'), 'utf8'),
  readFile(resolve(sourceDirectory, 'csun_walk_edges.csv'), 'utf8'),
  readFile(resolve(sourceDirectory, 'csun_walk_network.graphml'), 'utf8'),
])

const nodeRows = parseCsv(nodesCsv)
const edgeRows = parseCsv(edgesCsv)
const geometryByEdge = extractGeometryByEdge(graphml)

const nodes = Object.fromEntries(
  nodeRows.map(({ osmid, latitude, longitude }) => [osmid, [Number(latitude), Number(longitude)]]),
)

const adjacency = Object.fromEntries(Object.keys(nodes).map((nodeId) => [nodeId, []]))
const edges = edgeRows.map((row, edgeIndex) => {
  const from = row.u
  const to = row.v
  const meters = Number(row.length)
  const miles = Number(row.miles)
  const geometry = geometryByEdge.get(`${from}|${to}|${row.key}`) ?? [nodes[from], nodes[to]]

  if (!nodes[from] || !nodes[to]) {
    throw new Error(`Edge ${from} -> ${to} references a missing node`)
  }
  if (!Number.isFinite(meters) || meters < 0) {
    throw new Error(`Edge ${from} -> ${to} has an invalid length`)
  }

  adjacency[from].push([to, meters, edgeIndex])

  return {
    from,
    to,
    meters,
    miles,
    highway: row.highway || null,
    name: row.name || null,
    geometry,
  }
})

const output = {
  schemaVersion: 1,
  metadata: {
    name: 'CSUN pedestrian network',
    source: 'OpenStreetMap via OSMnx 2.2.0',
    attribution: '© OpenStreetMap contributors',
    directed: true,
    weight: 'meters',
    nodeCount: Object.keys(nodes).length,
    edgeCount: edges.length,
  },
  nodes,
  edges,
  adjacency,
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, JSON.stringify(output))

console.log(`Generated ${outputPath}`)
console.log(`${output.metadata.nodeCount} nodes, ${output.metadata.edgeCount} directed edges`)
