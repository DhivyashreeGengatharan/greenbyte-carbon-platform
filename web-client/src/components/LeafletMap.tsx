import React, { useEffect } from "react";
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
import type { RouteResponse } from "../api/routing";
import { type Location } from "./LocationSearchInput";
import "./LeafletMap.css";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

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

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

const MapAutoCenter: React.FC<{ origin: Location | null; destination: Location | null }> = ({ origin, destination }) => {
  const map = useMap();
  useEffect(() => {
    if (origin) {
      map.setView([origin.lat, origin.lon], 14, { animate: true });
    }
  }, [origin, map]);

  useEffect(() => {
    if (destination) {
      map.setView([destination.lat, destination.lon], 14, { animate: true });
    }
  }, [destination, map]);

  return null;
};

const MapClickHandler: React.FC<{ onClick: (latlng: [number, number]) => void }> = ({ onClick }) => {
  useMapEvents({
    click(e) {
      onClick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
};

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
        <MapAutoCenter origin={origin} destination={destination} />
        <MapClickHandler onClick={handleMapClick} />

        {origin && <Marker position={[origin.lat, origin.lon]} icon={createOriginIcon()} />}
        {destination && <Marker position={[destination.lat, destination.lon]} icon={createDestinationIcon()} />}

        {routesToRender.map((route) => {
          // Convert from [lon, lat] (GeoJSON) to [lat, lon] (Leaflet)
          const coords = route.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
          const isShortest = route.id === routeData?.shortestRouteId;
          const isEco = route.id === routeData?.ecoRouteId;
          const isOptimized = route.type === 'optimized';

          // shortest → blue | eco (different path) → green | optimized → orange
          let color = "#3b82f6";
          let weight = 5;
          let dashArray = "";
          let opacity = 0.85;

          if (isOptimized) {
            color = "#f97316";   // orange
            weight = 8;
            opacity = 1;
            dashArray = "1, 10";
          } else if (isEco && !isShortest) {
            color = "#22c55e";  // green
            weight = 6;
            opacity = 0.9;
          }

          return (
            <React.Fragment key={route.id}>
              {isOptimized && (
                <Polyline positions={coords} color="#f97316" weight={12} opacity={0.25} />
              )}
              <Polyline positions={coords} color={color} weight={weight} opacity={opacity} dashArray={dashArray} />
            </React.Fragment>
          );
        })}

        {routeData?.hotspotLocation && (
          <Marker position={[routeData.hotspotLocation.lat, routeData.hotspotLocation.lon]} icon={createHotspotIcon()}>
            <Popup>
              <div style={{ padding: "4px" }}>
                <b style={{ color: "#ef4444" }}>🔥 Emission Hotspot</b>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px" }}>Dynamic optimization rerouted your path here.</p>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
};
