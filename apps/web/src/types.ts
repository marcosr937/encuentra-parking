export type Role = "visitor" | "neighbor";
export type LabelId = "0" | "ECO" | "C" | "B" | "none" | "unknown";
export type ZoneStatus = "confirmed" | "stale" | "review";
export type DataMode = "demo" | "real";
export type Compatibility = "compatible" | "incompatible" | "unknown" | "caution" | "none";
export type Screen =
  | "welcome"
  | "role"
  | "vehicle"
  | "location"
  | "map"
  | "contribute"
  | "profile";

export interface GeoPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface ZoneComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface Zone {
  id: string;
  cityId: string;
  name: string;
  geometry: GeoPolygon;
  centroid: { lat: number; lng: number };
  walkMeters: number | null;
  walkMinutes: number | null;
  freeDays: string;
  freeHours: string;
  hasTimeLimit: boolean;
  restrictions: string[];
  zbeAffected: boolean;
  zbeNote: string | null;
  zbeReliable: boolean;
  compatibleLabels: LabelId[] | null;
  compatibility: Compatibility;
  lastConfirmedAt: string;
  confirmedDaysAgo: number;
  confirmationText: string;
  confirmationCount: number;
  comments: ZoneComment[];
  status: ZoneStatus;
  author: { id: string; label: string };
  photoUrl: string | null;
  isDemo: boolean;
}

export interface Destination {
  id: string;
  name: string;
  hint: string;
  lat: number;
  lng: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  earned: boolean;
}

export interface UserProfile {
  id: string;
  role: Role | null;
  label: LabelId | null;
  peopleHelped: number;
  createdAt: string;
}

export interface ContributeDraft {
  lat: number | null;
  lng: number | null;
  sizeMeters: number;
  name: string;
  days: string[];
  allDay: boolean;
  from: string;
  to: string;
  restrictions: string[];
  comment: string;
  photoDataUrl: string;
  photoName: string;
  zbeAffected: boolean;
}

export const LABELS: { id: LabelId; name: string; hint: string; cls: string }[] = [
  { id: "0", name: "0", hint: "Cero emisiones", cls: "badge-0" },
  { id: "ECO", name: "ECO", hint: "Híbrido o gas", cls: "badge-eco" },
  { id: "C", name: "C", hint: "Gasolina o diésel reciente", cls: "badge-c" },
  { id: "B", name: "B", hint: "Gasolina o diésel anterior", cls: "badge-b" },
  { id: "none", name: "Sin etiqueta", hint: "No tiene distintivo", cls: "badge-none" },
  { id: "unknown", name: "No lo sé", hint: "Lo revisas después", cls: "badge-unknown" },
];

export const DAYS = [
  { id: "L", label: "L" },
  { id: "M", label: "M" },
  { id: "X", label: "X" },
  { id: "J", label: "J" },
  { id: "V", label: "V" },
  { id: "S", label: "S" },
  { id: "D", label: "D" },
];

export const QUICK_RESTRICTIONS = [
  "Deja libres los vados",
  "Hay mercado semanal",
  "Limpieza de calles",
  "Mejor de noche",
  "Calles estrechas",
];

export const CARTAGENA = { lat: 37.6056, lng: -0.9869 };
