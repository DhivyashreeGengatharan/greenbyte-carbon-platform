import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMapEvents,
  Popup,
  useMap
} from "react-leaflet";
import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { calculateRoute, type RouteResponse } from "../api/routing";
import { type Location } from "./LocationSearchInput";
import "./LeafletMap.css";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

/* ─────────────────── ICON HELPERS ─────────────────── */

const createOriginIcon = () => {
  return L.divIcon({
    className: 'origin-marker',
    html: `<div style="
      width: 20px;
      height: 20px;
      background-color: #4caf50;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    "></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
};

const createDestinationIcon = () => {
  return L.divIcon({
    className: 'destination-marker',
    html: `<div style="
      width: 20px;
      height: 20px;
      background-color: #f44336;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    "></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
};

const createHotspotIcon = () => {
  return L.divIcon({
    className: 'hotspot-marker',
    html: `<div style="
      background-color: #ff5722;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 3px solid white;
      box-shadow: 0 0 15px rgba(255, 87, 34, 0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      animation: pulse 1.5s infinite;
    ">🔥</div>
    <style>
      @keyframes pulse {
        0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 87, 34, 0.7); }
        70% { transform: scale(1.1); box-shadow: 0 0 0 10px rgba(255, 87, 34, 0); }
        100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 87, 34, 0); }
      }
    </style>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
};

/** Creates a pulsing vehicle icon for simulation */
const createVehicleIcon = (color: string, emoji: string) => {
  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative; width:36px; height:36px;">
        <div style="
          position: absolute;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: ${color}22;
          animation: vehiclePulse 1.2s infinite;
        "></div>
        <div style="
          position: absolute;
          top: 4px; left: 4px;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: ${color};
          border: 3px solid white;
          box-shadow: 0 2px 12px ${color}88;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          z-index: 9999;
        ">${emoji}</div>
      </div>
      <style>
        @keyframes vehiclePulse {
          0% { transform: scale(0.8); opacity: 0.6; }
          70% { transform: scale(1.6); opacity: 0; }
          100% { transform: scale(0.8); opacity: 0; }
        }
      </style>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
};

/* ─────────────────── SIMULATION ENGINE ─────────────────── */

/**
 * Linearly interpolates between two [lat, lon] points.
 */
function lerpLatLng(
  a: [number, number],
  b: [number, number],
  t: number
): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Precomputes uniformly spaced points along a path at a given resolution.
 * This ensures smooth animation regardless of how sparse the original path is.
 */
function buildDensePoints(
  path: [number, number][],
  totalSteps: number
): [number, number][] {
  if (path.length < 2) return path;

  // Compute cumulative distances
  const cumDist: number[] = [0];
  for (let i = 1; i < path.length; i++) {
    const [la1, lo1] = path[i - 1];
    const [la2, lo2] = path[i];
    const d = Math.sqrt((la2 - la1) ** 2 + (lo2 - lo1) ** 2);
    cumDist.push(cumDist[i - 1] + d);
  }
  const totalDist = cumDist[cumDist.length - 1];

  const dense: [number, number][] = [];
  for (let step = 0; step <= totalSteps; step++) {
    const target = (step / totalSteps) * totalDist;
    // Binary-search the segment
    let lo = 0, hi = path.length - 2;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (cumDist[mid + 1] < target) lo = mid + 1;
      else hi = mid;
    }
    const segStart = cumDist[lo];
    const segEnd = cumDist[lo + 1];
    const t = segEnd === segStart ? 0 : (target - segStart) / (segEnd - segStart);
    dense.push(lerpLatLng(path[lo], path[lo + 1], t));
  }
  return dense;
}

const SIMULATION_STEPS = 1200; // frames of animation
// Baseline 9s, then 0.5s per km, capped at 15s for a better visibility
const getSimulationDuration = (km: number) => Math.max(9000, Math.min(15000, 9000 + km * 1000));

interface SimulationControllerProps {
  routeData: RouteResponse;
  onStart: () => void;
  onComplete: () => void;
  shouldRun: boolean;
}

/**
 * Inner component that has access to the Leaflet map via useMap().
 * Manages marker lifecycle and requestAnimationFrame loop entirely with refs.
 */
const SimulationController: React.FC<SimulationControllerProps> = ({
  routeData,
  onStart,
  onComplete,
  shouldRun,
}) => {
  const map = useMap();
  const rafRef = useRef<number | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const startTimeRef = useRef<number | null>(null);
  
  // Dense paths precomputed per simulation run
  const [densePaths, setDensePaths] = useState<Record<string, [number, number][]> | null>(null);

  const cleanup = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    Object.values(markersRef.current).forEach(m => m.remove());
    markersRef.current = {};
    startTimeRef.current = null;
  }, []);

  useEffect(() => {
    if (shouldRun && routeData?.routes) {
      const pathsMap: Record<string, [number, number][]> = {};
      const toPairs = (p: any[]): [number, number][] => 
        p.map(pt => Array.isArray(pt) ? [pt[0], pt[1]] : [pt.lat, pt.lng || pt.lon]);

      routeData.routes.forEach(route => {
        if (route.path) {
          pathsMap[route.id] = buildDensePoints(toPairs(route.path), SIMULATION_STEPS);
        }
      });
      setDensePaths(pathsMap);
    } else {
      setDensePaths(null);
      cleanup();
    }
  }, [shouldRun, routeData, cleanup]);

  useEffect(() => {
    if (!shouldRun || !densePaths || !routeData.routes) return;

    routeData.routes.forEach((route, i) => {
      if (!densePaths[route.id]) return;
      
      const isEco = route.id === routeData.ecoRouteId;
      const isShortest = route.id === routeData.shortestRouteId;
      
      let color = ALT_COLORS[i % ALT_COLORS.length];
      let emoji = '🚗';

      if (isEco) {
        color = "#22c55e";
        emoji = '🌿';
      } else if (isShortest) {
        color = "#3b82f6";
        emoji = '🚀'; 
      }

      const icon = createVehicleIcon(color, emoji);
      markersRef.current[route.id] = L.marker(densePaths[route.id][0], { 
        icon, 
        zIndexOffset: 2000 + (isEco ? 100 : 0) 
      }).addTo(map);
    });

    // Fit bounds once at the start to ensure all routes are in view
    const allCoords: [number, number][] = [];
    routeData.routes.forEach(r => {
      const p = r.path || [];
      p.forEach((pt: any) => {
        if (Array.isArray(pt)) allCoords.push([pt[0], pt[1]]);
        else allCoords.push([pt.lat, pt.lng || pt.lon]);
      });
    });
    if (allCoords.length > 0) {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [80, 80], maxZoom: 14 });
    }

    onStart();

    const animate = (timestamp: number) => {
      if (startTimeRef.current === null) startTimeRef.current = timestamp;
      const elapsed = timestamp - startTimeRef.current;
      
      const maxDistance = Math.max(...routeData.routes.map(r => r.summary.distanceKm));
      const duration = getSimulationDuration(maxDistance);
      const progress = Math.min(elapsed / duration, 1);

      const eased = progress < 0.5
        ? 2 * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const stepIdx = Math.min(Math.floor(eased * SIMULATION_STEPS), SIMULATION_STEPS);

      routeData.routes.forEach(route => {
        const marker = markersRef.current[route.id];
        const path = densePaths[route.id];
        if (marker && path && path[stepIdx]) {
          marker.setLatLng(path[stepIdx]);
        }
      });

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        routeData.routes.forEach(route => {
          const marker = markersRef.current[route.id];
          const path = densePaths[route.id];
          if (marker && path) {
            marker.setLatLng(path[SIMULATION_STEPS]);
          }
        });
        setTimeout(() => {
          cleanup();
          onComplete();
        }, 1000);
      }
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cleanup();
  }, [densePaths, shouldRun, map, onStart, onComplete, routeData, cleanup]);

  return null;
};

/* ─────────────────── MAP UTILITY COMPONENTS ─────────────────── */

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

const MapFitBounds: React.FC<{ origin: Location | null; destination: Location | null; routeData: RouteResponse | null }> = ({ origin, destination, routeData }) => {
  const map = useMap();

  useEffect(() => {
    if (routeData) {
      const mainRoute = routeData.routes?.find(r => r.id === routeData.ecoRouteId) || routeData.routes?.[0];
      if (mainRoute?.path?.length) {
        const toPairs = (p: any[]): [number, number][] => p.map(pt => Array.isArray(pt) ? [pt[0], pt[1]] : [pt.lat, pt.lng || pt.lon]);
        const bounds = L.latLngBounds(toPairs(mainRoute.path));
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
      }
    } else if (origin && destination) {
      const bounds = L.latLngBounds([
        [origin.lat, origin.lon],
        [destination.lat, destination.lon]
      ]);
      map.fitBounds(bounds, { padding: [80, 80] });
    } else if (origin) {
      map.setView([origin.lat, origin.lon], 13, { animate: true });
    } else if (destination) {
      map.setView([destination.lat, destination.lon], 13, { animate: true });
    }
  }, [origin, destination, routeData, map]);

  return null;
};

const ALT_COLORS = ["#a855f7", "#f59e0b", "#06b6d4", "#ec4899", "#84cc16"];

const RouteLegend: React.FC<{ routeData: RouteResponse; isSimulating: boolean }> = ({ routeData, isSimulating }) => {
  const routes = routeData.routes || [];
  
  const items = routes.map((route, i) => {
    const isEco = route.id === routeData.ecoRouteId;
    const isShortest = route.id === routeData.shortestRouteId;
    
    let label = "Alternative Route";
    let color = ALT_COLORS[i % ALT_COLORS.length];
    let simLabel = "🚗 Alternative Vehicle";

    if (isEco) {
      label = "Eco Route (Recommended)";
      color = "#22c55e";
      simLabel = "🌿 Eco Vehicle";
    } else if (isShortest) {
      label = "Shortest Route";
      color = "#3b82f6";
      simLabel = "🚀 Fastest Vehicle";
    }

    return {
      color,
      label: `${label} — ${route.summary.distanceKm.toFixed(1)} km`,
      simLabel
    };
  });

  return (
    <div style={{
      position: 'absolute',
      bottom: '24px',
      left: '12px',
      zIndex: 1000,
      background: 'rgba(255,255,255,0.95)',
      backdropFilter: 'blur(8px)',
      borderRadius: '12px',
      padding: '10px 14px',
      boxShadow: '0 2px 12px rgba(0,0,0,0.12)',
      border: '1px solid rgba(0,0,0,0.07)',
      minWidth: '200px',
    }}>
      <div style={{
        fontSize: '11px', fontWeight: '700', color: '#475569',
        marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em'
      }}>
        {isSimulating ? 'Simulation' : 'Route Legend'}
      </div>
      {items.map((item, i) => (
        <div key={i} style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          marginBottom: i < items.length - 1 ? '6px' : 0
        }}>
          <svg width="28" height="10" style={{ flexShrink: 0 }}>
            <line
              x1="0" y1="5" x2="28" y2="5"
              stroke={item.color}
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <div style={{
              fontSize: '12px', fontWeight: '600',
              color: '#1e293b', lineHeight: 1.2
            }}>
              {isSimulating && item.simLabel ? item.simLabel : item.label}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

const MapClickHandler: React.FC<{ onClick: (latlng: [number, number]) => void }> = ({ onClick }) => {
  useMapEvents({
    click(e) {
      onClick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
};

const SimulationButton: React.FC<{
  isSimulating: boolean;
  disabled: boolean;
  onRun: () => void;
}> = ({ isSimulating, disabled, onRun }) => (
  <button
    onClick={onRun}
    disabled={disabled}
    style={{
      position: 'absolute',
      bottom: '24px',
      right: '12px',
      zIndex: 1000,
      padding: '10px 18px',
      background: disabled && !isSimulating
        ? '#94a3b8'
        : isSimulating
          ? 'linear-gradient(135deg, #f97316, #ea580c)'
          : 'linear-gradient(135deg, #22c55e, #16a34a)',
      color: 'white',
      border: 'none',
      borderRadius: '12px',
      fontWeight: '700',
      fontSize: '13px',
      cursor: disabled ? 'not-allowed' : 'pointer',
      boxShadow: isSimulating
        ? '0 4px 16px rgba(249,115,22,0.5)'
        : '0 4px 16px rgba(34,197,94,0.4)',
      transition: 'all 0.25s ease',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      backdropFilter: 'blur(8px)',
      minWidth: '160px',
      justifyContent: 'center',
    }}
  >
    <span style={{ fontSize: '16px' }}>{isSimulating ? '⏳' : '▶️'}</span>
    {isSimulating ? 'Simulating...' : 'Run Simulation'}
  </button>
);

interface GreenPathMapProps {
  origin: Location | null;
  destination: Location | null;
  setOrigin: (val: Location | null) => void;
  setDestination: (val: Location | null) => void;
  routeData: RouteResponse | null;
  loading: boolean;
}

export const LeafletMap: React.FC<GreenPathMapProps> = ({
  origin,
  destination,
  setOrigin,
  setDestination,
  routeData,
}) => {
  const [isSimulating, setIsSimulating] = useState(false);
  const [shouldRunSim, setShouldRunSim] = useState(false);

  useEffect(() => {
    setShouldRunSim(false);
    setIsSimulating(false);
  }, [routeData]);

  const handleRunSim = () => {
    if (!routeData || isSimulating) return;
    setShouldRunSim(true);
  };

  const handleSimStart = () => {
    setIsSimulating(true);
  };

  const handleSimComplete = () => {
    setIsSimulating(false);
    setShouldRunSim(false);
  };

  const handleMapClick = (latlng: [number, number]) => {
    const loc: Location = { name: "Selected Point", lat: latlng[0], lon: latlng[1] };
    if (!origin) {
      setOrigin(loc);
      setDestination(null);
    } else if (!destination) {
      setDestination(loc);
    } else {
      setOrigin(loc);
      setDestination(null);
    }
  };

  const routesToRender = routeData?.routes || [];
  
  const renderOrder = [...routesToRender].sort((a, b) => {
    const rank = (r: typeof a) => {
      // Render shortest route (rank 1) then eco route (rank 2) on top
      if (r.id === routeData?.ecoRouteId) return 2;
      if (r.id === routeData?.shortestRouteId) return 1;
      return 0;
    };
    return rank(a) - rank(b);
  });

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      <MapContainer
        center={BENGALURU_CENTER}
        zoom={13}
        style={{ height: "100%", width: "100%" }}
        zoomControl={false}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <MapFitBounds origin={origin} destination={destination} routeData={routeData} />
        <MapClickHandler onClick={handleMapClick} />

        {origin && <Marker position={[origin.lat, origin.lon]} icon={createOriginIcon()} />}
        {destination && <Marker position={[destination.lat, destination.lon]} icon={createDestinationIcon()} />}

        {renderOrder.map((route) => {
          try {
            const pathArray = (route.path || []) as any[];
            let coords: [number, number][] = pathArray.map(p => {
              if (Array.isArray(p)) return [p[0] as number, p[1] as number];
              return [p.lat as number, (p.lng || p.lon) as number];
            });
            if (coords.length === 0) return null;

            const isEco = route.id === routeData?.ecoRouteId;
            const isShortest = route.id === routeData?.shortestRouteId;
            const isAlternative = routeData?.routeLabels?.[route.id] === "alternative";
            const isPrimaryAlternative = isAlternative || isShortest;

            const baseRoute = routeData?.routes?.find(r => r.id === routeData.shortestRouteId);
            if (baseRoute && route.id !== baseRoute.id) {
              const distDiff = Math.abs(route.summary.distanceKm - baseRoute.summary.distanceKm);
              if (distDiff < 0.1) { // 100m threshold
                const offset = 0.0003; // Increased offset for better visibility
                coords = coords.map(([lat, lon]) => [lat + offset, lon + offset]);
              }
            }

            // Variables have been moved and consolidated above

            let color = ALT_COLORS[renderOrder.indexOf(route) % ALT_COLORS.length];
            let weight = 5;
            let opacity = 0.85;

            if (isEco) {
              color = "#22c55e"; // Solid Green
              weight = 5;
              opacity = 1.0;
            } else if (isShortest) {
              color = "#3b82f6"; // Glowing Blue
              weight = 10;
              opacity = 0.4;
            }

            const label = isEco ? "🟢 Eco Route" : (isShortest ? "🔵 Shortest Route" : "⚪ Alternative Route");

            let reroutedCoords: [number, number][] = [];
            if (isEco && routeData?.optimizationTriggered && routeData?.hotspotLocation) {
              const hLat = routeData.hotspotLocation.lat;
              const hLon = (routeData.hotspotLocation as any).lng || (routeData.hotspotLocation as any).lon;
              let minIndex = 0, minDist = Infinity;
              coords.forEach((coord, idx) => {
                const d = Math.pow(coord[0] - hLat, 2) + Math.pow(coord[1] - hLon, 2);
                if (d < minDist) { minDist = d; minIndex = idx; }
              });
              const startIdx = Math.max(0, minIndex - 10);
              const endIdx = Math.min(coords.length - 1, minIndex + 10);
              reroutedCoords = coords.slice(startIdx, endIdx);
            }

            return (
              <React.Fragment key={route.id}>
                {isEco && !isPrimaryAlternative && (
                  <Polyline positions={coords} color="#22c55e" weight={12} opacity={0.1} />
                )}
                <Polyline
                  positions={coords}
                  color={color}
                  weight={weight}
                  opacity={opacity}
                >
                  <Popup>
                    <div style={{ padding: "4px", minWidth: "160px" }}>
                      <div style={{ fontWeight: "bold", marginBottom: "4px", borderBottom: "1px solid #eee", paddingBottom: "4px" }}>{label}</div>
                      <div style={{ fontSize: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
                        <span>📏 Distance:</span> <strong>{route.summary.distanceKm.toFixed(1)} km</strong>
                        <span>⏱️ Duration:</span> <strong>{route.summary.durationMin} min</strong>
                      </div>
                    </div>
                  </Popup>
                </Polyline>
                {reroutedCoords.length > 0 && (
                  <Polyline
                    positions={reroutedCoords}
                    color="#f97316"
                    weight={weight + 1}
                    opacity={0.8}
                    dashArray="10, 10"
                  />
                )}
              </React.Fragment>
            );
          } catch (error) {
            console.error('Error rendering route:', error, route);
            return null;
          }
        })}

        {routeData?.hotspotLocation && (
          <Marker position={[routeData.hotspotLocation.lat, (routeData.hotspotLocation as any).lng || (routeData.hotspotLocation as any).lon]} icon={createHotspotIcon()}>
            <Popup>
              <div style={{ padding: "4px" }}>
                <b style={{ color: "#ef4444" }}>🔥 Emission Hotspot</b>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px" }}>Dynamic optimization rerouted your path here.</p>
              </div>
            </Popup>
          </Marker>
        )}

        {routeData?.interventionZones?.map((zone, idx) => (
          <Marker
            key={`zone-${idx}`}
            position={[zone.lat, zone.lon]}
            icon={L.divIcon({
              className: 'intervention-marker',
              html: `<div style="
                background-color: ${zone.type === 'high' ? '#ef4444' : '#f59e0b'};
                width: 24px;
                height: 24px;
                border-radius: 50%;
                border: 2px solid white;
                box-shadow: 0 0 10px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
              ">⚠️</div>`,
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            })}
          >
            <Popup>
              <div style={{ padding: "4px" }}>
                <b style={{ color: zone.type === 'high' ? "#ef4444" : "#f59e0b" }}>
                  {zone.type === 'high' ? 'High Risk Zone' : 'Moderate Risk Zone'}
                </b>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px" }}>AQI: {zone.aqi}</p>
                <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "#64748b" }}>Suggested for environmental intervention.</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {routeData && (
          <SimulationController
            routeData={routeData}
            shouldRun={shouldRunSim}
            onStart={handleSimStart}
            onComplete={handleSimComplete}
          />
        )}
      </MapContainer>

      {routeData && (
        <RouteLegend routeData={routeData} isSimulating={isSimulating} />
      )}

      <SimulationButton
        isSimulating={isSimulating}
        disabled={!routeData || isSimulating}
        onRun={handleRunSim}
      />
    </div>
  );
};
