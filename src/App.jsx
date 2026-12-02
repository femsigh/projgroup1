import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const CSUN = [34.2410, -118.5290]

export default function App() {
  return (
    <MapContainer center={CSUN} zoom={16} style={{ height: '100%' }}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <CircleMarker center={CSUN} radius={8}><Popup>CSUN</Popup></CircleMarker>
    </MapContainer>
  )
}