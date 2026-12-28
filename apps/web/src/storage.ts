import type { ContributeDraft, DataMode, LabelId, Role, Zone } from "./types";

const KEYS = {
  deviceId: "ep.deviceId",
  onboarding: "ep.onboardingDone",
  role: "ep.role",
  label: "ep.label",
  location: "ep.locationAllowed",
  mode: "ep.mode",
  draft: "ep.draft",
  zones: "ep.cachedZones",
  pendingZone: "ep.pendingArrivalZone",
};

export function emptyDraft(): ContributeDraft {
  return {
    lat: null,
    lng: null,
    sizeMeters: 220,
    name: "",
    days: ["L", "M", "X", "J", "V", "S", "D"],
    allDay: true,
    from: "20:00",
    to: "08:00",
    restrictions: [],
    comment: "",
    photoDataUrl: "",
    photoName: "",
    zbeAffected: false,
  };
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getDeviceId(): string {
  const existing = localStorage.getItem(KEYS.deviceId);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(KEYS.deviceId, id);
  return id;
}

export const storage = {
  getOnboardingDone: () => read(KEYS.onboarding, false),
  setOnboardingDone: (value: boolean) => write(KEYS.onboarding, value),
  getRole: () => read<Role | null>(KEYS.role, null),
  setRole: (value: Role | null) => write(KEYS.role, value),
  getLabel: () => read<LabelId | null>(KEYS.label, null),
  setLabel: (value: LabelId | null) => write(KEYS.label, value),
  getLocationAllowed: () => read<boolean | null>(KEYS.location, null),
  setLocationAllowed: (value: boolean | null) => write(KEYS.location, value),
  getMode: () => read<DataMode>(KEYS.mode, "demo"),
  setMode: (value: DataMode) => write(KEYS.mode, value),
  getDraft: () => ({ ...emptyDraft(), ...read<Partial<ContributeDraft>>(KEYS.draft, {}) }),
  setDraft: (value: ContributeDraft) => write(KEYS.draft, value),
  clearDraft: () => localStorage.removeItem(KEYS.draft),
  getCachedZones: () => read<Zone[]>(KEYS.zones, []),
  setCachedZones: (value: Zone[]) => write(KEYS.zones, value),
  getPendingZone: () => read<string | null>(KEYS.pendingZone, null),
  setPendingZone: (value: string | null) => write(KEYS.pendingZone, value),
};
