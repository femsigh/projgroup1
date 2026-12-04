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
