import { getDeviceId } from "./storage";
import type {
  Badge,
  DataMode,
  Destination,
  LabelId,
  Role,
  UserProfile,
  Zone,
} from "./types";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("X-Device-Id", getDeviceId());
  if (!(options.body instanceof FormData) && !headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "No se ha podido completar la acción.");
  }
  return data as T;
}

export const api = {
  session: () =>
    request<{ user: UserProfile }>("/api/session", {
      method: "POST",
      body: JSON.stringify({ deviceId: getDeviceId() }),
    }),
  me: () => request<{ user: UserProfile; zones: Zone[]; badges: Badge[] }>("/api/me"),
  updateMe: (payload: { role?: Role; label?: LabelId | null }) =>
    request<{ user: UserProfile; badges: Badge[] }>("/api/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  zones: (params: {
    lat: number;
    lng: number;
    radius: number;
    noTimeLimit: boolean;
    label: LabelId | null;
    compatibleOnly: boolean;
    mode: DataMode;
  }) => {
    const query = new URLSearchParams({
      city: "cartagena",
      lat: String(params.lat),
      lng: String(params.lng),
      radius: String(params.radius),
      noTimeLimit: String(params.noTimeLimit),
      compatibleOnly: String(params.compatibleOnly),
      mode: params.mode,
    });
    if (params.label) query.set("label", params.label);
    return request<{ zones: Zone[]; demo: boolean }>(`/api/zones?${query}`);
  },
  zone: (id: string, lat: number, lng: number, label: LabelId | null) => {
    const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    if (label) query.set("label", label);
    return request<{ zone: Zone }>(`/api/zones/${id}?${query}`);
  },
  search: (q: string, mode: DataMode) =>
    request<{ results: Destination[]; warning?: string }>(
      `/api/search?${new URLSearchParams({ q, city: "Cartagena", mode })}`,
    ),
  confirm: (id: string, result: "yes" | "no", reason?: string) =>
    request<{ zone: Zone; message: string }>(`/api/zones/${id}/confirmations`, {
      method: "POST",
      body: JSON.stringify({ result, reason }),
    }),
  report: (id: string, text: string) =>
    request<{ zone: Zone; message: string }>(`/api/zones/${id}/reports`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  publish: (form: FormData) =>
    request<{ zone: Zone; photoFailed: boolean; message: string }>("/api/zones", {
      method: "POST",
      body: form,
    }),
  help: (lat: number, lng: number) =>
    request<{ message: string }>("/api/help-requests", {
      method: "POST",
      body: JSON.stringify({ city: "cartagena", lat, lng }),
    }),
};
