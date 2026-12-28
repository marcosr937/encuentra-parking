import { asRows, type AppDatabase } from "./db.ts";
import { daysSince, haversineMeters, walkMinutes } from "./geo.ts";
import { computeStatus, confirmationLabel } from "./status.ts";
import type { CommentRow, Label, UserRow, ZoneRow, ZoneStatus } from "./types.ts";

export function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function refreshZoneStatus(db: AppDatabase, zone: ZoneRow): ZoneRow {
  const next = computeStatus(zone.status, zone.last_confirmed_at);
  if (next !== zone.status) {
    db.prepare("UPDATE zones SET status = ? WHERE id = ?").run(next, zone.id);
    return { ...zone, status: next };
  }
  return zone;
}

export function serializeUser(user: UserRow) {
  return {
    id: user.id,
    role: user.role,
    label: user.label,
    peopleHelped: user.people_helped,
    createdAt: user.created_at,
  };
}

export function serializeZone(
  db: AppDatabase,
  zoneInput: ZoneRow,
  origin?: { lat: number; lng: number } | null,
  label?: Label | null,
) {
  const zone = refreshZoneStatus(db, zoneInput);
  const comments = db
    .prepare("SELECT * FROM comments WHERE zone_id = ? ORDER BY created_at DESC")
    .all(zone.id);
  const commentRows = asRows<CommentRow>(comments);
  const author = db.prepare("SELECT role FROM users WHERE id = ?").get(zone.author_id) as
    | { role: string | null }
    | undefined;
  const meters = origin
    ? Math.round(haversineMeters(origin.lat, origin.lng, zone.centroid_lat, zone.centroid_lng))
    : null;
  const days = daysSince(zone.last_confirmed_at);
  const compatibleLabels = parseJson<Label[] | null>(zone.compatible_labels, null);
  const compatibility = compatibilityFor(zone, label ?? null, compatibleLabels);

  return {
    id: zone.id,
    cityId: zone.city_id,
    name: zone.name,
    geometry: parseJson(zone.geometry, { type: "Polygon", coordinates: [] }),
    centroid: { lat: zone.centroid_lat, lng: zone.centroid_lng },
    walkMeters: meters,
    walkMinutes: meters == null ? null : walkMinutes(meters),
    freeDays: zone.free_days,
    freeHours: zone.free_hours,
    hasTimeLimit: Boolean(zone.has_time_limit),
    restrictions: parseJson<string[]>(zone.restrictions, []),
    zbeAffected: Boolean(zone.zbe_affected),
    zbeNote: zone.zbe_note,
    zbeReliable: Boolean(zone.zbe_reliable),
    compatibleLabels,
    compatibility,
    lastConfirmedAt: zone.last_confirmed_at,
    confirmedDaysAgo: days,
    confirmationText: confirmationLabel(days),
    confirmationCount: zone.confirmation_count,
    comments: commentRows.map((comment) => ({
      id: comment.id,
      author: comment.author_label,
      text: comment.text,
      createdAt: comment.created_at,
    })),
    status: zone.status as ZoneStatus,
    author: {
      id: zone.author_id,
      label: author?.role === "neighbor" ? "Vecino colaborador" : "Persona de la comunidad",
    },
    photoUrl: zone.photo_url,
    isDemo: Boolean(zone.is_demo),
  };
}

function compatibilityFor(
  zone: ZoneRow,
  label: Label | null,
  compatibleLabels: Label[] | null,
): "compatible" | "incompatible" | "unknown" | "caution" | "none" {
  if (!zone.zbe_affected) return "none";
  if (!zone.zbe_reliable || !compatibleLabels) return "caution";
  if (!label || label === "unknown") return "unknown";
  return compatibleLabels.includes(label) ? "compatible" : "incompatible";
}

export function badgesFor(db: AppDatabase, user: UserRow) {
  const zoneCount = (
    db.prepare("SELECT COUNT(*) AS count FROM zones WHERE author_id = ?").get(user.id) as { count: number }
  ).count;
  const reports = (
    db.prepare("SELECT COUNT(*) AS count FROM reports WHERE user_id = ?").get(user.id) as { count: number }
  ).count;
  const negatives = (
    db
      .prepare("SELECT COUNT(*) AS count FROM confirmations WHERE user_id = ? AND result = 'no'")
      .get(user.id) as { count: number }
  ).count;

  return [
    {
      id: "primera-zona",
      name: "Primera zona",
      description: "Publica una zona amplia para visitantes.",
      earned: zoneCount >= 1,
    },
    {
      id: "vecino-util",
      name: "Vecino útil",
      description: "Alguien confirma que pudo aparcar gracias a tu zona.",
      earned: user.people_helped >= 1,
    },
    {
      id: "tres-aportes",
      name: "Tres aportes",
      description: "Publica tres zonas distintas.",
      earned: zoneCount >= 3,
    },
    {
      id: "aviso-util",
      name: "Aviso útil",
      description: "Avisaste de un error o de que no pudiste aparcar.",
      earned: reports + negatives >= 1,
    },
  ];
}
