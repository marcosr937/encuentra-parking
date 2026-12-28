import type { GeoPolygon } from "./types.ts";
import { MIN_ZONE_AREA_M2, WALK_METERS_PER_MINUTE } from "./types.ts";

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function walkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / WALK_METERS_PER_MINUTE));
}

export function centroidOf(polygon: GeoPolygon): { lat: number; lng: number } {
  const ring = polygon.coordinates[0] ?? [];
  const points = ring.slice(0, -1);
  if (points.length === 0) {
    return { lat: 0, lng: 0 };
  }
  const sum = points.reduce(
    (acc, [lng, lat]) => ({ lat: acc.lat + lat, lng: acc.lng + lng }),
    { lat: 0, lng: 0 },
  );
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

export function polygonAreaM2(polygon: GeoPolygon): number {
  const ring = polygon.coordinates[0] ?? [];
  if (ring.length < 4) return 0;
  const origin = centroidOf(polygon);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  const projected = ring.map(([lng, lat]) => ({
    x: (lng - origin.lng) * metersPerDegLng,
    y: (lat - origin.lat) * metersPerDegLat,
  }));
  let area = 0;
  for (let i = 0; i < projected.length - 1; i += 1) {
    area += projected[i].x * projected[i + 1].y - projected[i + 1].x * projected[i].y;
  }
  return Math.abs(area) / 2;
}

export function isWideEnough(polygon: GeoPolygon): boolean {
  return polygonAreaM2(polygon) >= MIN_ZONE_AREA_M2;
}

export function rectanglePolygon(
  lat: number,
  lng: number,
  halfLat: number,
  halfLng: number,
): GeoPolygon {
  return {
    type: "Polygon",
    coordinates: [[
      [lng - halfLng, lat - halfLat],
      [lng + halfLng, lat - halfLat],
      [lng + halfLng, lat + halfLat],
      [lng - halfLng, lat + halfLat],
      [lng - halfLng, lat - halfLat],
    ]],
  };
}

export function daysAgoIso(days: number, from = new Date()): string {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString();
}

export function daysSince(iso: string, now = new Date()): number {
  const then = new Date(iso).getTime();
  return Math.max(0, Math.floor((now.getTime() - then) / 86400000));
}
