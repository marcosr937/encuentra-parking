export type Role = "visitor" | "neighbor";
export type Label = "0" | "ECO" | "C" | "B" | "none" | "unknown";
export type ZoneStatus = "confirmed" | "stale" | "review";
export type ConfirmResult = "yes" | "no";
export type NoReason = "lleno" | "pago" | "prohibido" | "otro";
export type DataMode = "demo" | "real";

export interface GeoPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface UserRow {
  id: string;
  device_id: string;
  role: Role | null;
  label: Label | null;
  people_helped: number;
  created_at: string;
}

export interface CityRow {
  id: string;
  name: string;
  slug: string;
  center_lat: number;
  center_lng: number;
}

export interface ZoneRow {
  id: string;
  city_id: string;
  name: string;
  geometry: string;
  centroid_lat: number;
  centroid_lng: number;
  free_days: string;
  free_hours: string;
  has_time_limit: number;
  restrictions: string;
  zbe_affected: number;
  zbe_note: string | null;
  zbe_reliable: number;
  compatible_labels: string | null;
  last_confirmed_at: string;
  confirmation_count: number;
  status: ZoneStatus;
  author_id: string;
  photo_url: string | null;
  is_demo: number;
  created_at: string;
}

export interface CommentRow {
  id: string;
  zone_id: string;
  author_label: string;
  text: string;
  created_at: string;
}

export const LABELS: Label[] = ["0", "ECO", "C", "B", "none", "unknown"];
export const STALE_DAYS = 90;
export const WALK_METERS_PER_MINUTE = 80;
export const MIN_ZONE_AREA_M2 = 150 * 150;
