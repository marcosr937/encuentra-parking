import { daysSince } from "./geo.ts";
import { STALE_DAYS, type ZoneStatus } from "./types.ts";

export function computeStatus(
  current: ZoneStatus,
  lastConfirmedAt: string,
  now = new Date(),
): ZoneStatus {
  if (current === "review") return "review";
  return daysSince(lastConfirmedAt, now) > STALE_DAYS ? "stale" : "confirmed";
}

export function confirmationLabel(days: number): string {
  if (days <= 0) return "Confirmada hoy";
  if (days === 1) return "Confirmada hace 1 día";
  return `Confirmada hace ${days} días`;
}
