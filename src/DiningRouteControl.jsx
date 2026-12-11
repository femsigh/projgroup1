import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import { Polyline, useMap } from 'react-leaflet'
import campusGraph from './data/campus-graph.json'
import { findRoute } from './routing.js'

// Buildings are starting vertices. Restaurants are destination vertices.
// Buildings are sorted alphabetically to make the starting-point list easier to use.
const buildings = campusGraph.nodes
  .filter(node => node.type === 'building')
  .sort((a, b) => a.name.localeCompare(b.name))

const restaurants = campusGraph.nodes.filter(
  node => node.type === 'restaurant'
)

const profileOptions = [
  { id: 'distanceOnly', label: 'Shortest walk' },
  { id: 'standard', label: 'Avoid crowds (simulated)' },
  { id: 'avoidStairs', label: 'Prefer fewer stairs' },
  { id: 'wheelchair', label: 'Exclude stairs' },
]

// Match the marker colors used by the campus map in App.jsx.
const legendMarkers = [
  { label: 'Buildings', color: '#d22030', outline: '#8b0000' },
  { label: 'Dining spots', color: '#f59e0b', outline: '#92400e' },
  { label: 'Walkway connections', color: '#005bbb', outline: '#005bbb' },
]

const panelStyle = {
  width: 'min(275px, calc(100vw - 85px))',
  maxHeight: '48vh',
  overflowY: 'auto',
  boxSizing: 'border-box',
  padding: '12px',
  background: 'white',
  color: '#252525',
  font: '14px/1.4 system-ui, sans-serif',
}

const fieldStyle = {
  display: 'block',
  marginBottom: '10px',
  fontWeight: 600,
}

const inputStyle = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  marginTop: '3px',
  padding: '6px',
  font: 'inherit',
}

const legendRowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
}

export default function DiningRouteControl() {
  const map = useMap()
  const [panel, setPanel] = useState(null)
  const [buildingId, setBuildingId] = useState('')
  const [profileName, setProfileName] = useState('distanceOnly')
  const [time, setTime] = useState('12:00')
  const [restaurantId, setRestaurantId] = useState('')

  // Keep clicks and scrolling inside the panel from moving the map.
  useEffect(() => {
    const container = L.DomUtil.create('div', 'leaflet-bar')
    L.DomEvent.disableClickPropagation(container)
    L.DomEvent.disableScrollPropagation(container)

    const control = L.control({ position: 'topright' })
    control.onAdd = () => container
    control.addTo(map)
    setPanel(container)

    return () => {
      control.remove()
    }
  }, [map])

  // Switching dining spots reuses the routes for the current search.
  const routes = useMemo(() => {
    if (!buildingId) return []

    const reachable = []

    for (const restaurant of restaurants) {
      // Week 5: the routing module uses Dijkstra's algorithm.
      // The building is the source and this restaurant is the target.
      const result = findRoute(buildingId, restaurant.id, {
        profileName,
        time,
      })

      if (result.found) {
        reachable.push({ restaurant, result })
      }
    }

    // Rank by route cost for this preference, then by name for ties.
    return reachable.sort((a, b) =>
      a.result.weightedCost - b.result.weightedCost ||
      a.restaurant.name.localeCompare(b.restaurant.name)
    )
  }, [buildingId, profileName, time])

  // Show the chosen dining spot, defaulting to the top-ranked result.
  const selected =
    routes.find(item => item.restaurant.id === restaurantId) ?? routes[0]

  useEffect(() => {
    if (!selected) return

    const { x: width, y: height } = map.getSize()
    const narrow = width < 650
    const panelHeight = panel?.offsetHeight ?? 0

    // Leave room for the panel when zooming to the walking route.
    map.fitBounds(selected.result.coordinates, {
      paddingTopLeft: [
        20,
        narrow ? Math.min(panelHeight + 20, height / 2) : 20,
      ],
      paddingBottomRight: [narrow ? 20 : 310, 25],
      maxZoom: 18,
    })
  }, [map, panel, selected])

  return (
    <>
      {/* Draw the selected route through its ordered map coordinates. */}
      {selected && (
        <Polyline
          positions={selected.result.coordinates}
          pathOptions={{ color: '#005bbb', weight: 6, opacity: 0.9 }}
          interactive={false}
        />
      )}

      {panel && createPortal(
        <section aria-label="Dining routes" style={panelStyle}>
          <h2 style={{ margin: '0 0 10px', fontSize: '19px' }}>
            Dining routes
          </h2>

          <label style={fieldStyle}>
            Start from
            <select
              style={inputStyle}
              value={buildingId}
              onChange={event => {
                setBuildingId(event.target.value)
                setRestaurantId('')
              }}
            >
              <option value="">Choose a building</option>
              {buildings.map(building => (
                <option key={building.id} value={building.id}>
                  {building.name}
                </option>
              ))}
            </select>
          </label>

          <label style={fieldStyle}>
            Route preference
            <select
              style={inputStyle}
              value={profileName}
              onChange={event => {
                setProfileName(event.target.value)
                setRestaurantId('')
              }}
            >
              {profileOptions.map(profile => (
                <option key={profile.id} value={profile.id}>
                  {profile.label}
                </option>
              ))}
            </select>
          </label>

          {profileName !== 'distanceOnly' && (
            <label style={fieldStyle}>
              Departure time
              <input
                type="time"
                style={inputStyle}
                value={time}
                onChange={event => {
                  if (event.target.value) {
                    setTime(event.target.value)
                    setRestaurantId('')
                  }
                }}
              />
            </label>
          )}

          {selected && (
            <label style={fieldStyle}>
              {profileName === 'distanceOnly'
                ? 'Dining spots · nearest first'
                : 'Dining spots · best match first'}
              <select
                style={inputStyle}
                value={selected.restaurant.id}
                onChange={event => setRestaurantId(event.target.value)}
              >
                {routes.map(({ restaurant, result }) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name} · {Math.round(result.distanceMeters)} m
                  </option>
                ))}
              </select>
            </label>
          )}

          <div
            role="status"
            style={{ borderTop: '1px solid #ddd', paddingTop: '8px' }}
          >
            {selected ? (
              <span>
                Walk to <strong>{selected.restaurant.name}</strong>
                <br />
                {Math.round(selected.result.distanceMeters)} m
                {' · '}
                about {selected.result.estimatedWalkingMinutes} min
              </span>
            ) : buildingId ? (
              'No dining spots are reachable with this preference.'
            ) : (
              'Choose a building to see dining routes.'
            )}
          </div>

          {profileName === 'wheelchair' && (
            <p style={{ margin: '8px 0 0', fontSize: '13px' }}>
              Excludes mapped stairs. Slopes and entrances are unverified.
            </p>
          )}

          <details
            open
            style={{
              marginTop: '12px',
              paddingTop: '8px',
              borderTop: '1px solid #ddd',
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
              Map legend
            </summary>

            <ul
              style={{
                display: 'grid',
                gap: '6px',
                listStyle: 'none',
                margin: '8px 0 0',
                padding: 0,
              }}
            >
              {legendMarkers.map(({ label, color, outline }) => (
                <li key={label} style={legendRowStyle}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      backgroundColor: color,
                      border: `2px solid ${outline}`,
                      boxSizing: 'border-box',
                    }}
                  />
                  {label}
                </li>
              ))}

              <li style={legendRowStyle}>
                <span
                  aria-hidden="true"
                  style={{ width: '22px', borderTop: '3px solid #005bbb' }}
                />
                Walking route
              </li>
            </ul>

            <p style={{ margin: '8px 0 0' }}>
              Dashed lines link buildings and dining spots to the nearest
              walkway point.
            </p>
          </details>
        </section>,
        panel,
      )}
    </>
  )
}