import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import campusGraph from './data/campus-graph.json'

const CSUN = [34.2410, -118.5290]

const nodesById = new Map(campusGraph.nodes.map((node) => [node.id, node]))
const buildingConnections = campusGraph.edges
  .map((edge) => {
    const from = nodesById.get(edge.from)
    const to = nodesById.get(edge.to)

    if (from?.type === 'building') {
      return { building: from, walkway: to, edge }
    }

    if (to?.type === 'building') {
      return { building: to, walkway: from, edge }
    }

    return null
  })
  .filter(Boolean)

export default function App() {
  return (
    <MapContainer center={CSUN} zoom={16} style={{ height: '100%' }}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {buildingConnections.map(({ building, walkway }) => (
        <Polyline
          key={`line-${building.id}-${walkway.id}`}
          positions={[
            [building.lat, building.lng],
            [walkway.lat, walkway.lng],
          ]}
          pathOptions={{ color: '#d22030', weight: 3, dashArray: '6 6' }}
        />
      ))}

      {buildingConnections.map(({ building, walkway, edge }) => (
        <CircleMarker
          key={`walkway-${building.id}-${walkway.id}`}
          center={[walkway.lat, walkway.lng]}
          radius={5}
          pathOptions={{ color: '#005bbb', fillColor: '#005bbb', fillOpacity: 1 }}
        >
          <Popup>
            Pedestrian node {walkway.id}<br />
            Connected to {building.name}<br />
            {edge.length} meters away
          </Popup>
        </CircleMarker>
      ))}

      {buildingConnections.map(({ building, edge }) => (
        <CircleMarker
          key={`building-${building.id}`}
          center={[building.lat, building.lng]}
          radius={8}
          pathOptions={{ color: '#8b0000', fillColor: '#d22030', fillOpacity: 1 }}
        >
          <Popup>{building.name}<br />Access connection: {edge.length} meters</Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
