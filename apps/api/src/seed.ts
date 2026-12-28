import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { openDatabase, type AppDatabase } from "./db.ts";
import { daysAgoIso, rectanglePolygon } from "./geo.ts";
import { computeStatus } from "./status.ts";

const CITY_ID = "city-cartagena";

const DEMO_AUTHORS = [
  { id: "user-demo-lucia", device: "demo-lucia", role: "neighbor" as const },
  { id: "user-demo-ensanche", device: "demo-ensanche", role: "neighbor" as const },
  { id: "user-demo-puerto", device: "demo-puerto", role: "neighbor" as const },
];

function upsertUser(db: AppDatabase, id: string, deviceId: string, role: "visitor" | "neighbor") {
  const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(id);
  if (existing) return;
  db.prepare(
    "INSERT INTO users (id, device_id, role, label, people_helped, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, deviceId, role, "C", 0, new Date().toISOString());
}

export function seedDatabase(db: AppDatabase, { resetDemo = true } = {}) {
  db.prepare(
    `INSERT INTO cities (id, name, slug, center_lat, center_lng)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng`,
  ).run(CITY_ID, "Cartagena", "cartagena", 37.6056, -0.9869);

  for (const author of DEMO_AUTHORS) {
    upsertUser(db, author.id, author.device, author.role);
  }

  if (resetDemo) {
    const demoZones = db.prepare("SELECT id FROM zones WHERE is_demo = 1").all() as { id: string }[];
    for (const zone of demoZones) {
      db.prepare("DELETE FROM comments WHERE zone_id = ?").run(zone.id);
      db.prepare("DELETE FROM confirmations WHERE zone_id = ?").run(zone.id);
      db.prepare("DELETE FROM reports WHERE zone_id = ?").run(zone.id);
      db.prepare("DELETE FROM zones WHERE id = ?").run(zone.id);
    }
  }

  const zones = [
    {
      id: "santa-lucia",
      name: "Santa Lucía, junto al parque",
      lat: 37.6124,
      lng: -0.9968,
      halfLat: 0.0016,
      halfLng: 0.0021,
      days: "Lunes a domingo",
      hours: "Todo el día",
      hasTimeLimit: 0,
      restrictions: ["Deja libres los vados", "No ocupes el paso de peatones"],
      zbe: 0,
      zbeNote: null,
      zbeReliable: 0,
      labels: null,
      confirmedDaysAgo: 2,
      confirmations: 18,
      author: "user-demo-lucia",
      comments: [
        { author: "Vecina de Santa Lucía", text: "Zona amplia de calles residenciales. Contrasta siempre las señales al llegar." },
        { author: "Vecino colaborador", text: "Mejor las calles interiores, no la avenida." },
      ],
    },
    {
      id: "ensanche",
      name: "Ensanche, calles interiores",
      lat: 37.6168,
      lng: -0.9862,
      halfLat: 0.0015,
      halfLng: 0.002,
      days: "Laborables y fines de semana",
      hours: "Laborables de 20:00 a 8:00 y fines de semana",
      hasTimeLimit: 1,
      restrictions: ["Dato de demostración: por la mañana entre semana puede haber regulación"],
      zbe: 0,
      zbeNote: null,
      zbeReliable: 0,
      labels: null,
      confirmedDaysAgo: 6,
      confirmations: 11,
      author: "user-demo-ensanche",
      comments: [
        { author: "Vecino del Ensanche", text: "A partir de las 20:00 se queda más tranquilo. Revisa el horario en la ficha." },
      ],
    },
    {
      id: "puerto",
      name: "Alrededores del puerto deportivo",
      lat: 37.5988,
      lng: -0.9814,
      halfLat: 0.0014,
      halfLng: 0.0019,
      days: "Todos los días",
      hours: "De 21:00 a 9:00",
      hasTimeLimit: 1,
      restrictions: ["Dato de demostración: de día hay más movimiento de carga y descarga"],
      zbe: 0,
      zbeNote: null,
      zbeReliable: 0,
      labels: null,
      confirmedDaysAgo: 11,
      confirmations: 9,
      author: "user-demo-puerto",
      comments: [
        { author: "Vecina del puerto", text: "De noche es más fácil orientarse. Evita bloquear accesos a locales." },
      ],
    },
    {
      id: "casco-norte",
      name: "Borde norte del casco",
      lat: 37.6072,
      lng: -0.9891,
      halfLat: 0.0014,
      halfLng: 0.0018,
      days: "Lunes a sábado",
      hours: "Todo el día",
      hasTimeLimit: 0,
      restrictions: ["Dato de demostración: los domingos puede haber mercado cerca"],
      zbe: 0,
      zbeNote: null,
      zbeReliable: 0,
      labels: null,
      confirmedDaysAgo: 112,
      confirmations: 4,
      author: "user-demo-lucia",
      comments: [
        { author: "Visitante", text: "Hace tiempo que nadie confirma esta zona. Tómalo como pista antigua." },
      ],
    },
    {
      id: "zbe-oeste",
      name: "Acceso oeste al casco",
      lat: 37.6048,
      lng: -0.9924,
      halfLat: 0.0013,
      halfLng: 0.0017,
      days: "Lunes a domingo",
      hours: "Todo el día",
      hasTimeLimit: 0,
      restrictions: ["Ejemplo de demostración: consulta siempre las normas vigentes de la ciudad"],
      zbe: 1,
      zbeNote:
        "Dato de demostración, no es una norma oficial de Cartagena: en este ejemplo ficticio, un vehículo sin etiqueta no es compatible. Contrasta siempre la información local.",
      zbeReliable: 1,
      labels: ["0", "ECO", "C", "B", "unknown"],
      confirmedDaysAgo: 3,
      confirmations: 15,
      author: "user-demo-ensanche",
      comments: [
        { author: "Vecino del casco", text: "Si tu coche no tiene etiqueta, en este ejemplo de demostración mejor mira Santa Lucía o el Ensanche." },
      ],
    },
    {
      id: "estacion",
      name: "Entorno de la estación",
      lat: 37.6096,
      lng: -0.9742,
      halfLat: 0.0016,
      halfLng: 0.002,
      days: "Lunes a domingo",
      hours: "Todo el día",
      hasTimeLimit: 0,
      restrictions: ["Zona amplia, algo más alejada del centro"],
      zbe: 0,
      zbeNote: null,
      zbeReliable: 0,
      labels: null,
      confirmedDaysAgo: 19,
      confirmations: 7,
      author: "user-demo-puerto",
      comments: [
        { author: "Vecino de la estación", text: "Buena opción si vas con tiempo para caminar." },
      ],
    },
  ];

  const insertZone = db.prepare(`
    INSERT OR IGNORE INTO zones (
      id, city_id, name, geometry, centroid_lat, centroid_lng, free_days, free_hours,
      has_time_limit, restrictions, zbe_affected, zbe_note, zbe_reliable, compatible_labels,
      last_confirmed_at, confirmation_count, status, author_id, photo_url, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insertComment = db.prepare(
    "INSERT INTO comments (id, zone_id, author_label, text, created_at) VALUES (?, ?, ?, ?, ?)",
  );

  for (const zone of zones) {
    const lastConfirmedAt = daysAgoIso(zone.confirmedDaysAgo);
    const status = computeStatus("confirmed", lastConfirmedAt);
    const exists = db.prepare("SELECT id FROM zones WHERE id = ?").get(zone.id);
    if (exists && !resetDemo) continue;
    insertZone.run(
      zone.id,
      CITY_ID,
      zone.name,
      JSON.stringify(rectanglePolygon(zone.lat, zone.lng, zone.halfLat, zone.halfLng)),
      zone.lat,
      zone.lng,
      zone.days,
      zone.hours,
      zone.hasTimeLimit,
      JSON.stringify(zone.restrictions),
      zone.zbe,
      zone.zbeNote,
      zone.zbeReliable,
      zone.labels ? JSON.stringify(zone.labels) : null,
      lastConfirmedAt,
      zone.confirmations,
      status,
      zone.author,
      null,
      daysAgoIso(zone.confirmedDaysAgo + 20),
    );
    for (const comment of zone.comments) {
      insertComment.run(randomUUID(), zone.id, comment.author, comment.text, lastConfirmedAt);
    }
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  const db = openDatabase();
  seedDatabase(db);
  console.log("Datos semilla de Cartagena listos.");
}
