import { useEffect } from "react";
import { CircleMarker, MapContainer, Polygon, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { polygonLatLngs } from "../geo";
import type { Destination, Zone } from "../types";

function Recenter({ lat, lng, zoom }: { lat: number; lng: number; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], zoom ?? map.getZoom(), { animate: true });
  }, [lat, lng, zoom, map]);
  return null;
}

function ClickCapture({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick?.(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function zoneStyle(zone: Zone, selected: boolean) {
  if (zone.status === "review") {
    return { color: "#c01c28", fillColor: "#c01c28", fillOpacity: selected ? 0.42 : 0.28, weight: selected ? 3 : 2 };
  }
  if (zone.status === "stale") {
    return { color: "#9a6200", fillColor: "#b86e00", fillOpacity: selected ? 0.42 : 0.28, weight: selected ? 3 : 2 };
  }
  return { color: "#157a3a", fillColor: "#157a3a", fillOpacity: selected ? 0.42 : 0.28, weight: selected ? 3 : 2 };
}

export function MapCanvas({
  center,
  zones,
  selectedId,
  user,
  destination,
  draft,
  onSelect,
  onPick,
  zoom = 15,
}: {
  center: { lat: number; lng: number };
  zones: Zone[];
  selectedId?: string | null;
  user?: { lat: number; lng: number } | null;
  destination?: Destination | null;
  draft?: { lat: number; lng: number; sizeMeters: number } | null;
  onSelect?: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  zoom?: number;
}) {
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={zoom} zoomControl={false} attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter lat={center.lat} lng={center.lng} />
      <ClickCapture onPick={onPick} />
      {zones.map((zone) => (
        <Polygon
          key={zone.id}
          positions={polygonLatLngs(zone.geometry)}
          pathOptions={zoneStyle(zone, zone.id === selectedId)}
          eventHandlers={{ click: () => onSelect?.(zone.id) }}
        />
      ))}
      {draft ? (
        <Polygon
          positions={polygonLatLngs({
            type: "Polygon",
            coordinates: [[
              [draft.lng - draft.sizeMeters / 2 / (111320 * Math.cos((draft.lat * Math.PI) / 180)), draft.lat - draft.sizeMeters / 2 / 111320],
              [draft.lng + draft.sizeMeters / 2 / (111320 * Math.cos((draft.lat * Math.PI) / 180)), draft.lat - draft.sizeMeters / 2 / 111320],
              [draft.lng + draft.sizeMeters / 2 / (111320 * Math.cos((draft.lat * Math.PI) / 180)), draft.lat + draft.sizeMeters / 2 / 111320],
              [draft.lng - draft.sizeMeters / 2 / (111320 * Math.cos((draft.lat * Math.PI) / 180)), draft.lat + draft.sizeMeters / 2 / 111320],
              [draft.lng - draft.sizeMeters / 2 / (111320 * Math.cos((draft.lat * Math.PI) / 180)), draft.lat - draft.sizeMeters / 2 / 111320],
            ]],
          })}
          pathOptions={{ color: "#155eef", fillColor: "#155eef", fillOpacity: 0.22, dashArray: "6 4", weight: 2 }}
        />
      ) : null}
      {user ? (
        <CircleMarker center={[user.lat, user.lng]} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: "#155eef", fillOpacity: 1 }} />
      ) : null}
      {destination ? (
        <CircleMarker center={[destination.lat, destination.lng]} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#0f3fad", fillOpacity: 1 }} />
      ) : null}
    </MapContainer>
  );
}
