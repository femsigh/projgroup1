import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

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
