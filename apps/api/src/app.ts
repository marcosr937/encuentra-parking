import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { asRow, asRows, type AppDatabase } from "./db.ts";
import { apiDocsHtml } from "./docs.ts";
import { centroidOf, haversineMeters, isWideEnough } from "./geo.ts";
import { seedDatabase } from "./seed.ts";
import { badgesFor, serializeUser, serializeZone } from "./serialize.ts";
import { computeStatus } from "./status.ts";
import type { DataMode, GeoPolygon, Label, Role, UserRow, ZoneRow } from "./types.ts";
import { LABELS } from "./types.ts";

const DEMO_DESTINATIONS = [
  { id: "teatro", name: "Teatro Romano", hint: "Casco histórico", lat: 37.5993, lng: -0.9846 },
  { id: "puerto", name: "Puerto de Cartagena", hint: "Paseo marítimo", lat: 37.5978, lng: -0.9805 },
  { id: "estadio", name: "Estadio Cartagonova", hint: "Ensanche", lat: 37.6094, lng: -0.9793 },
  { id: "hospital", name: "Hospital de Santa Lucía", hint: "Oeste de la ciudad", lat: 37.5685, lng: -1.0164 },
  { id: "ayuntamiento", name: "Ayuntamiento de Cartagena", hint: "Centro", lat: 37.6004, lng: -0.9819 },
];

const uploadDir = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR)
  : process.env.VERCEL
    ? "/tmp/uploads"
    : resolve(dirname(fileURLToPath(import.meta.url)), "../uploads");
mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("PHOTO_TYPE"));
      return;
    }
    cb(null, true);
  },
});

const roleSchema = z.enum(["visitor", "neighbor"]);
const labelSchema = z.enum(["0", "ECO", "C", "B", "none", "unknown"]);

function deviceIdFrom(req: Request): string | null {
  const header = req.header("x-device-id");
  if (header && header.trim()) return header.trim();
  if (typeof req.body?.deviceId === "string") return req.body.deviceId;
  return null;
}

function getUser(db: AppDatabase, deviceId: string): UserRow | undefined {
  return asRow<UserRow | undefined>(db.prepare("SELECT * FROM users WHERE device_id = ?").get(deviceId));
}

function requireUser(db: AppDatabase, req: Request, res: Response): UserRow | null {
  const deviceId = deviceIdFrom(req);
  if (!deviceId) {
    res.status(401).json({ error: "Falta identificar el dispositivo." });
    return null;
  }
  const user = getUser(db, deviceId);
  if (!user) {
    res.status(401).json({ error: "Sesión no encontrada. Vuelve a entrar en la app." });
    return null;
  }
  return user;
}

function originFrom(query: Request["query"]) {
  const lat = Number(query.lat);
  const lng = Number(query.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return null;
}

function authorLabel(user: UserRow) {
  if (user.role === "neighbor") return "Vecino colaborador";
  if (user.role === "visitor") return "Visitante";
  return "Persona de la comunidad";
}

async function searchNominatim(query: string, city?: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("q", city ? `${query}, ${city}, España` : `${query}, España`);
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "EncuentraParkingMVP/1.0 (uso local de demostracion)",
    },
  });
  if (!response.ok) return [];
  const data = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    name?: string;
  }>;
  return data.map((item, index) => ({
    id: `osm-${index}-${item.lat}`,
    name: item.name || item.display_name.split(",")[0],
    hint: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
  }));
}

export function createApp(db: AppDatabase) {
  seedDatabase(db, { resetDemo: false });
  const zoneCount = (db.prepare("SELECT COUNT(*) AS count FROM zones WHERE is_demo = 1").get() as { count: number }).count;
  if (zoneCount === 0) seedDatabase(db, { resetDemo: true });

  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN ?? true }));
  app.use(express.json({ limit: "2mb" }));
  app.use("/uploads", express.static(uploadDir));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/docs", (_req, res) => {
    res.type("html").send(apiDocsHtml);
  });

  app.post("/api/session", (req, res) => {
    const deviceId = typeof req.body?.deviceId === "string" ? req.body.deviceId.trim() : "";
    if (!deviceId) {
      res.status(400).json({ error: "Necesitamos un identificador de dispositivo." });
      return;
    }
    let user = getUser(db, deviceId);
    if (!user) {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO users (id, device_id, role, label, people_helped, created_at) VALUES (?, ?, NULL, NULL, 0, ?)",
      ).run(id, deviceId, new Date().toISOString());
      user = getUser(db, deviceId);
    }
    res.json({ user: serializeUser(user!) });
  });

  app.get("/api/me", (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;
    const zones = asRows<ZoneRow>(db.prepare("SELECT * FROM zones WHERE author_id = ? ORDER BY created_at DESC").all(user.id));
    res.json({
      user: serializeUser(user),
      zones: zones.map((zone) => serializeZone(db, zone)),
      badges: badgesFor(db, user),
    });
  });

  app.patch("/api/me", (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;
    const parsed = z
      .object({
        role: roleSchema.optional(),
        label: labelSchema.nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Revisa el rol o la etiqueta del vehículo." });
      return;
    }
    const role = (parsed.data.role ?? user.role) as Role | null;
    const label = parsed.data.label === undefined ? user.label : parsed.data.label;
    db.prepare("UPDATE users SET role = ?, label = ? WHERE id = ?").run(role, label, user.id);
    const updated = asRow<UserRow>(db.prepare("SELECT * FROM users WHERE id = ?").get(user.id));
    res.json({ user: serializeUser(updated), badges: badgesFor(db, updated) });
  });

  app.get("/api/cities", (_req, res) => {
    const cities = db.prepare("SELECT * FROM cities ORDER BY name").all();
    res.json({ cities });
  });

  app.get("/api/zones", (req, res) => {
    const citySlug = String(req.query.city ?? "cartagena");
    const city = db.prepare("SELECT * FROM cities WHERE slug = ?").get(citySlug) as
      | { id: string; center_lat: number; center_lng: number }
      | undefined;
    if (!city) {
      res.status(404).json({ error: "Todavía no hay datos de esa ciudad." });
      return;
    }
    const mode = (String(req.query.mode ?? "demo") === "real" ? "real" : "demo") as DataMode;
    const origin = originFrom(req.query) ?? { lat: city.center_lat, lng: city.center_lng };
    const radius = Number(req.query.radius ?? 2000);
    const noTimeLimit = String(req.query.noTimeLimit ?? "") === "true";
    const label = LABELS.includes(req.query.label as Label) ? (req.query.label as Label) : null;
    const compatibleOnly = String(req.query.compatibleOnly ?? "") === "true";

    const rows = asRows<ZoneRow>(
      db.prepare("SELECT * FROM zones WHERE city_id = ? AND is_demo = ?").all(city.id, mode === "demo" ? 1 : 0),
    );

    const zones = rows
      .map((zone) => serializeZone(db, zone, origin, label))
      .filter((zone) => (zone.walkMeters ?? 0) <= (Number.isFinite(radius) ? radius : 2000))
      .filter((zone) => (noTimeLimit ? !zone.hasTimeLimit : true))
      .filter((zone) => {
        if (!compatibleOnly) return true;
        return zone.compatibility !== "incompatible";
      })
      .sort((a, b) => (a.walkMeters ?? 0) - (b.walkMeters ?? 0));

    res.json({
      mode,
      demo: mode === "demo",
      origin,
      zones,
    });
  });

  app.get("/api/zones/:id", (req, res) => {
    const zone = asRow<ZoneRow | undefined>(db.prepare("SELECT * FROM zones WHERE id = ?").get(req.params.id));
    if (!zone) {
      res.status(404).json({ error: "No encontramos esa zona." });
      return;
    }
    const city = db.prepare("SELECT * FROM cities WHERE id = ?").get(zone.city_id) as {
      center_lat: number;
      center_lng: number;
    };
    const origin = originFrom(req.query) ?? { lat: city.center_lat, lng: city.center_lng };
    const label = LABELS.includes(req.query.label as Label) ? (req.query.label as Label) : null;
    res.json({ zone: serializeZone(db, zone, origin, label) });
  });

  app.post("/api/zones", (req, res, next) => {
    upload.single("photo")(req, res, (error) => {
      if (error) {
        (req as Request & { photoFailed?: boolean }).photoFailed = true;
      }
      next();
    });
  }, (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;

    let raw = req.body;
    if (typeof req.body?.payload === "string") {
      try {
        raw = JSON.parse(req.body.payload);
      } catch {
        res.status(400).json({ error: "No se han podido leer los datos de la zona." });
        return;
      }
    }
    const parsed = z
      .object({
        city: z.string().default("cartagena"),
        name: z.string().trim().min(3).max(60),
        geometry: z.object({
          type: z.literal("Polygon"),
          coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))).min(1),
        }),
        freeDays: z.string().trim().min(1),
        freeHours: z.string().trim().min(1),
        hasTimeLimit: z.boolean(),
        restrictions: z.array(z.string()).default([]),
        comment: z.string().trim().max(280).optional(),
        mode: z.enum(["demo", "real"]).default("demo"),
        zbeAffected: z.boolean().optional(),
      })
      .safeParse(raw);

    if (!parsed.success) {
      res.status(400).json({ error: "Revisa el nombre, el área y los horarios de la zona." });
      return;
    }

    const geometry = parsed.data.geometry as GeoPolygon;
    if (!isWideEnough(geometry)) {
      res.status(400).json({
        error: "Marca una zona amplia para visitantes, no un punto delante de un portal.",
      });
      return;
    }

    const city = db.prepare("SELECT * FROM cities WHERE slug = ?").get(parsed.data.city) as
      | { id: string }
      | undefined;
    if (!city) {
      res.status(404).json({ error: "Todavía no hay datos de esa ciudad." });
      return;
    }

    const photoFailed = Boolean((req as Request & { photoFailed?: boolean }).photoFailed);
    const photoUrl = !photoFailed && req.file ? `/uploads/${req.file.filename}` : null;
    const centroid = centroidOf(geometry);
    const id = randomUUID();
    const now = new Date().toISOString();
    const isDemo = parsed.data.mode === "demo" ? 1 : 0;

    db.prepare(`
      INSERT INTO zones (
        id, city_id, name, geometry, centroid_lat, centroid_lng, free_days, free_hours,
        has_time_limit, restrictions, zbe_affected, zbe_note, zbe_reliable, compatible_labels,
        last_confirmed_at, confirmation_count, status, author_id, photo_url, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 1, 'confirmed', ?, ?, ?, ?)
    `).run(
      id,
      city.id,
      parsed.data.name,
      JSON.stringify(geometry),
      centroid.lat,
      centroid.lng,
      parsed.data.freeDays,
      parsed.data.freeHours,
      parsed.data.hasTimeLimit ? 1 : 0,
      JSON.stringify(parsed.data.restrictions),
      parsed.data.zbeAffected ? 1 : 0,
      parsed.data.zbeAffected
        ? "Puede haber ZBE. Contrasta la información local. No hay un dato oficial fiable en este aporte."
        : null,
      now,
      user.id,
      photoUrl,
      isDemo,
      now,
    );

    if (parsed.data.comment) {
      db.prepare(
        "INSERT INTO comments (id, zone_id, author_label, text, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(randomUUID(), id, authorLabel(user), parsed.data.comment, now);
    }

    const zone = asRow<ZoneRow>(db.prepare("SELECT * FROM zones WHERE id = ?").get(id));
    res.status(201).json({
      zone: serializeZone(db, zone),
      photoFailed: photoFailed || (Boolean(req.body?.hadPhoto) && !photoUrl),
      message: "Zona publicada. Vas a ayudar a quien visite tu ciudad.",
    });
  });

  app.post("/api/zones/:id/confirmations", (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;
    const zone = asRow<ZoneRow | undefined>(db.prepare("SELECT * FROM zones WHERE id = ?").get(req.params.id));
    if (!zone) {
      res.status(404).json({ error: "No encontramos esa zona." });
      return;
    }
    const parsed = z
      .object({
        result: z.enum(["yes", "no"]),
        reason: z.enum(["lleno", "pago", "prohibido", "otro"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success || (parsed.data.result === "no" && !parsed.data.reason)) {
      res.status(400).json({ error: "Indica si pudiste aparcar y, si no, el motivo." });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO confirmations (id, zone_id, user_id, result, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(randomUUID(), zone.id, user.id, parsed.data.result, parsed.data.reason ?? null, now);

    if (parsed.data.result === "yes") {
      const nextStatus = zone.status === "review" ? "review" : computeStatus("confirmed", now);
      db.prepare(
        "UPDATE zones SET confirmation_count = confirmation_count + 1, last_confirmed_at = ?, status = ? WHERE id = ?",
      ).run(now, nextStatus, zone.id);
      if (zone.author_id !== user.id) {
        db.prepare("UPDATE users SET people_helped = people_helped + 1 WHERE id = ?").run(zone.author_id);
      }
    } else {
      const reasonText: Record<string, string> = {
        lleno: "Estaba lleno",
        pago: "Era de pago",
        prohibido: "Estaba prohibido",
        otro: "Otro motivo",
      };
      db.prepare("UPDATE zones SET status = 'review' WHERE id = ?").run(zone.id);
      db.prepare(
        "INSERT INTO comments (id, zone_id, author_label, text, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(
        randomUUID(),
        zone.id,
        authorLabel(user),
        `No pude aparcar: ${reasonText[parsed.data.reason!].toLowerCase()}.`,
        now,
      );
    }

    const updated = asRow<ZoneRow>(db.prepare("SELECT * FROM zones WHERE id = ?").get(zone.id));
    res.json({
      zone: serializeZone(db, updated),
      message:
        parsed.data.result === "yes"
          ? "Gracias. Has confirmado esta zona para otros visitantes."
          : "Zona marcada para revisar. Gracias por avisar.",
    });
  });

  app.post("/api/zones/:id/reports", (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;
    const zone = asRow<ZoneRow | undefined>(db.prepare("SELECT * FROM zones WHERE id = ?").get(req.params.id));
    if (!zone) {
      res.status(404).json({ error: "No encontramos esa zona." });
      return;
    }
    const parsed = z.object({ text: z.string().trim().min(6).max(280) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Cuéntanos qué no cuadra, con un poco más de detalle." });
      return;
    }
    const now = new Date().toISOString();
    db.prepare("INSERT INTO reports (id, zone_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)").run(
      randomUUID(),
      zone.id,
      user.id,
      parsed.data.text,
      now,
    );
    db.prepare("UPDATE zones SET status = 'review' WHERE id = ?").run(zone.id);
    const updated = asRow<ZoneRow>(db.prepare("SELECT * FROM zones WHERE id = ?").get(zone.id));
    res.status(201).json({
      zone: serializeZone(db, updated),
      message: "Aviso enviado. Hemos marcado la zona para revisarla.",
    });
  });

  app.get("/api/search", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    const city = String(req.query.city ?? "Cartagena");
    const mode = String(req.query.mode ?? "demo") === "real" ? "real" : "demo";
    if (!q) {
      res.json({
        results: mode === "demo" ? DEMO_DESTINATIONS : [],
      });
      return;
    }
    const local = DEMO_DESTINATIONS.filter((item) =>
      `${item.name} ${item.hint}`.toLowerCase().includes(q.toLowerCase()),
    );
    if (mode === "demo") {
      res.json({ results: local });
      return;
    }
    try {
      const remote = await searchNominatim(q, city);
      res.json({ results: remote.length ? remote : local });
    } catch {
      res.json({ results: local, warning: "No se ha podido buscar en el mapa. Prueba con un destino de la lista." });
    }
  });

  app.post("/api/help-requests", (req, res) => {
    const user = requireUser(db, req, res);
    if (!user) return;
    const city = db.prepare("SELECT * FROM cities WHERE slug = ?").get(String(req.body?.city ?? "cartagena")) as
      | { id: string }
      | undefined;
    if (!city) {
      res.status(404).json({ error: "Todavía no hay datos de esa ciudad." });
      return;
    }
    db.prepare(
      "INSERT INTO help_requests (id, city_id, user_id, lat, lng, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(
      randomUUID(),
      city.id,
      user.id,
      Number.isFinite(Number(req.body?.lat)) ? Number(req.body.lat) : null,
      Number.isFinite(Number(req.body?.lng)) ? Number(req.body.lng) : null,
      new Date().toISOString(),
    );
    res.status(201).json({
      message: "Hemos pedido ayuda a los vecinos. Cuando alguien aporte una zona amplia cerca, la verás en el mapa.",
    });
  });

  const apiDir = dirname(fileURLToPath(import.meta.url));
  const webDist = [
    process.env.WEB_DIST,
    resolve(apiDir, "../../../public"),
    resolve(apiDir, "../../web/dist"),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => resolve(value))
    .find((value) => existsSync(join(value, "index.html")));
  if (webDist) {
    app.use(express.static(webDist));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
        next();
        return;
      }
      res.sendFile(join(webDist, "index.html"));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(error);
    res.status(500).json({ error: "Ha ocurrido un problema. Inténtalo de nuevo en unos segundos." });
  });

  return app;
}

export function distanceBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  return haversineMeters(a.lat, a.lng, b.lat, b.lng);
}
