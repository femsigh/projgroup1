let graphPromise

export function loadCampusGraph() {
  if (!graphPromise) {
    const dataUrl = `${import.meta.env.BASE_URL}data/csun-walk-graph.json`
    graphPromise = fetch(dataUrl).then((response) => {
      if (!response.ok) {
        throw new Error(`Could not load campus graph: ${response.status} ${response.statusText}`)
      }
      return response.json()
    })
  }

  return graphPromise
}

class MinHeap {
  #items = []

  get size() {
    return this.#items.length
  }

  push(value) {
    this.#items.push(value)
    let index = this.#items.length - 1

    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.#items[parent].distance <= value.distance) break
      this.#items[index] = this.#items[parent]
      index = parent
    }

    this.#items[index] = value
  }

  pop() {
    if (this.#items.length === 0) return undefined

    const minimum = this.#items[0]
    const last = this.#items.pop()
    if (this.#items.length === 0) return minimum

    let index = 0
    while (true) {
      const left = index * 2 + 1
      const right = left + 1
      if (left >= this.#items.length) break

      const smallerChild = right < this.#items.length
        && this.#items[right].distance < this.#items[left].distance
        ? right
        : left

      if (this.#items[smallerChild].distance >= last.distance) break
      this.#items[index] = this.#items[smallerChild]
      index = smallerChild
    }

    this.#items[index] = last
    return minimum
  }
}

export function shortestPath(graph, startNodeId, destinationNodeId) {
  const start = String(startNodeId)
  const destination = String(destinationNodeId)

  if (!graph.nodes[start]) throw new Error(`Unknown starting node: ${start}`)
  if (!graph.nodes[destination]) throw new Error(`Unknown destination node: ${destination}`)

  const distances = new Map([[start, 0]])
  const previous = new Map()
  const queue = new MinHeap()
  queue.push({ nodeId: start, distance: 0 })

  while (queue.size > 0) {
    const current = queue.pop()
    if (current.distance !== distances.get(current.nodeId)) continue
    if (current.nodeId === destination) break

    for (const [neighborId, meters, edgeIndex] of graph.adjacency[current.nodeId] ?? []) {
      const candidate = current.distance + meters
      if (candidate >= (distances.get(neighborId) ?? Infinity)) continue

      distances.set(neighborId, candidate)
      previous.set(neighborId, { nodeId: current.nodeId, edgeIndex })
      queue.push({ nodeId: neighborId, distance: candidate })
    }
  }

  if (!distances.has(destination)) return null

  const nodeIds = [destination]
  const edgeIndices = []
  let currentNode = destination

  while (currentNode !== start) {
    const step = previous.get(currentNode)
    edgeIndices.push(step.edgeIndex)
    currentNode = step.nodeId
    nodeIds.push(currentNode)
  }

  nodeIds.reverse()
  edgeIndices.reverse()
  const distanceMeters = distances.get(destination)

  return {
    nodeIds,
    edgeIndices,
    distanceMeters,
    distanceMiles: distanceMeters / 1609.344,
  }
}

export function routeCoordinates(graph, edgeIndices) {
  const coordinates = []

  for (const edgeIndex of edgeIndices) {
    const geometry = graph.edges[edgeIndex]?.geometry ?? []
    for (const coordinate of geometry) {
      const previous = coordinates.at(-1)
      if (!previous || previous[0] !== coordinate[0] || previous[1] !== coordinate[1]) {
        coordinates.push(coordinate)
      }
    }
  }

  return coordinates
}
