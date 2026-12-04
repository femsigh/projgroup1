import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { routeCoordinates, shortestPath } from '../src/lib/campusGraph.js'

test('generated campus graph has valid nodes and edges', async () => {
  const graph = JSON.parse(await readFile('public/data/csun-walk-graph.json', 'utf8'))

  assert.equal(graph.metadata.nodeCount, Object.keys(graph.nodes).length)
  assert.equal(graph.metadata.edgeCount, graph.edges.length)
  assert.ok(graph.metadata.nodeCount > 0)
  assert.ok(graph.metadata.edgeCount > 0)

  for (const edge of graph.edges) {
    assert.ok(graph.nodes[edge.from])
    assert.ok(graph.nodes[edge.to])
    assert.ok(edge.meters >= 0)
  }
})

test('Dijkstra returns the minimum-weight route', () => {
  const graph = {
    nodes: {
      A: [34.1, -118.1],
      B: [34.2, -118.2],
      C: [34.3, -118.3],
    },
    adjacency: {
      A: [['B', 10, 0], ['C', 50, 2]],
      B: [['C', 15, 1]],
      C: [],
    },
    edges: [
      { geometry: [[34.1, -118.1], [34.2, -118.2]] },
      { geometry: [[34.2, -118.2], [34.3, -118.3]] },
      { geometry: [[34.1, -118.1], [34.3, -118.3]] },
    ],
  }

  const result = shortestPath(graph, 'A', 'C')

  assert.deepEqual(result.nodeIds, ['A', 'B', 'C'])
  assert.deepEqual(result.edgeIndices, [0, 1])
  assert.equal(result.distanceMeters, 25)
  assert.deepEqual(routeCoordinates(graph, result.edgeIndices), [
    [34.1, -118.1],
    [34.2, -118.2],
    [34.3, -118.3],
  ])
})
