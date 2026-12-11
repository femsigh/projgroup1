import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import campusGraph from './data/campus-graph.json'
import DiningRouteControl from './DiningRouteControl.jsx'
const CSUN = [34.2410, -118.5290]

// Store campus nodes by ID so each edge can quickly find its connected nodes.
const nodesById = new Map(campusGraph.nodes.map((node) => [node.id, node]))
const isDestination = (node) => node?.type === 'building' || node?.type === 'restaurant'
const destinationConnections = campusGraph.edges
  .map((edge) => {
    const from = nodesById.get(edge.from)
    const to = nodesById.get(edge.to)

    if (isDestination(from)) {
      return { destination: from, walkway: to, edge }
    }

    if (isDestination(to)) {
      return { destination: to, walkway: from, edge }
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

      {destinationConnections.map(({ destination, walkway }) => (
        <Polyline
          key={`line-${destination.id}-${walkway.id}`}
          positions={[
            [destination.lat, destination.lng],
            [walkway.lat, walkway.lng],
          ]}
          pathOptions={{
            color: destination.type === 'restaurant' ? '#d97706' : '#d22030',
            weight: 3,
            dashArray: '6 6',
          }}
        />
      ))}

      {destinationConnections.map(({ destination, walkway, edge }) => (
        <CircleMarker
          key={`walkway-${destination.id}-${walkway.id}`}
          center={[walkway.lat, walkway.lng]}
          radius={5}
          pathOptions={{ color: '#005bbb', fillColor: '#005bbb', fillOpacity: 1 }}
        >
          <Popup>
            Pedestrian node {walkway.id}<br />
            Connected to {destination.name}<br />
            {edge.length} meters away
          </Popup>
        </CircleMarker>
      ))}

      {destinationConnections.map(({ destination, edge }) => (
        <CircleMarker
          key={`destination-${destination.id}`}
          center={[destination.lat, destination.lng]}
          radius={8}
          pathOptions={{
            color: destination.type === 'restaurant' ? '#92400e' : '#8b0000',
            fillColor: destination.type === 'restaurant' ? '#f59e0b' : '#d22030',
            fillOpacity: 1,
          }}
        >
          <Popup>{destination.name}<br />Access connection: {edge.length} meters</Popup>
        </CircleMarker>
      ))}
            <DiningRouteControl />
    </MapContainer>
  )
}
