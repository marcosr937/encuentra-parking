import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { openDatabase, type AppDatabase } from "./db.ts";
import { rectanglePolygon } from "./geo.ts";
import { seedDatabase } from "./seed.ts";

describe("API Encuentra Parking", () => {
  let db: AppDatabase;
  let app: ReturnType<typeof createApp>;
  const deviceId = "test-device";

  beforeEach(() => {
    const dir = mkdtempSync(join(tmpdir(), "parking-"));
    db = openDatabase(join(dir, "test.sqlite"));
    seedDatabase(db, { resetDemo: true });
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
  });

  async function session() {
    await request(app).post("/api/session").send({ deviceId }).expect(200);
  }

  it("confirma una zona con sí", async () => {
    await session();
    const before = await request(app).get("/api/zones/santa-lucia").expect(200);
    const response = await request(app)
      .post("/api/zones/santa-lucia/confirmations")
      .set("X-Device-Id", deviceId)
      .send({ result: "yes" })
      .expect(200);
    expect(response.body.zone.confirmationCount).toBe(before.body.zone.confirmationCount + 1);
    expect(response.body.zone.confirmedDaysAgo).toBe(0);
  });

  it("marca la zona para revisar si no se pudo aparcar", async () => {
    await session();
    const response = await request(app)
      .post("/api/zones/ensanche/confirmations")
      .set("X-Device-Id", deviceId)
      .send({ result: "no", reason: "lleno" })
      .expect(200);
    expect(response.body.zone.status).toBe("review");
  });

  it("pasa a revisión cuando se reporta un error", async () => {
    await session();
    const response = await request(app)
      .post("/api/zones/puerto/reports")
      .set("X-Device-Id", deviceId)
      .send({ text: "Ahora parece zona de pago" })
      .expect(201);
    expect(response.body.zone.status).toBe("review");
  });

  it("marca como antigua una zona de más de 90 días", async () => {
    const response = await request(app).get("/api/zones/casco-norte").expect(200);
    expect(response.body.zone.status).toBe("stale");
    expect(response.body.zone.confirmedDaysAgo).toBeGreaterThan(90);
  });

  it("rechaza una zona demasiado pequeña", async () => {
    await session();
    const tiny = rectanglePolygon(37.6056, -0.9869, 0.0001, 0.0001);
    const response = await request(app)
      .post("/api/zones")
      .set("X-Device-Id", deviceId)
      .send({
        city: "cartagena",
        name: "Portal",
        geometry: tiny,
        freeDays: "Lunes a domingo",
        freeHours: "Todo el día",
        hasTimeLimit: false,
        restrictions: [],
        mode: "demo",
      })
      .expect(400);
    expect(response.body.error).toMatch(/zona amplia/i);
  });
});
