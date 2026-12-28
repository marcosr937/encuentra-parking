import type { GeoPolygon } from "./types";

export function rectanglePolygon(
  lat: number,
  lng: number,
  sizeMeters: number,
): GeoPolygon {
  const half = sizeMeters / 2;
  const dLat = half / 111320;
  const dLng = half / (111320 * Math.cos((lat * Math.PI) / 180));
  return {
    type: "Polygon",
    coordinates: [[
      [lng - dLng, lat - dLat],
      [lng + dLng, lat - dLat],
      [lng + dLng, lat + dLat],
      [lng - dLng, lat + dLat],
      [lng - dLng, lat - dLat],
    ]],
  };
}

export function polygonLatLngs(geometry: GeoPolygon): [number, number][] {
  return (geometry.coordinates[0] ?? []).map(([lng, lat]) => [lat, lng]);
}

export function formatDistance(meters: number | null): string {
  if (meters == null) return "Distancia no disponible";
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

export function walkingDirectionsUrl(lat: number, lng: number): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=w`;
  }
  if (/Android/i.test(ua)) {
    return `geo:${lat},${lng}?q=${lat},${lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}

export function dataUrlToFile(dataUrl: string, filename: string): File | null {
  if (!dataUrl) return null;
  const [header, body] = dataUrl.split(",");
  const mime = header.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename || "zona.jpg", { type: mime });
}
