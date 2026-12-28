import { config } from "dotenv";
import { resolve } from "node:path";
import { createApp } from "./app.ts";
import { openDatabase } from "./db.ts";
import { seedDatabase } from "./seed.ts";

config({ path: resolve(process.cwd(), "../../.env") });
config();

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const db = openDatabase();
seedDatabase(db, { resetDemo: false });
const demoCount = (db.prepare("SELECT COUNT(*) AS count FROM zones WHERE is_demo = 1").get() as { count: number }).count;
if (demoCount === 0) seedDatabase(db);

const app = createApp(db);
app.listen(port, host, () => {
  console.log(`Encuentra Parking en http://${host}:${port}`);
  console.log(`Documentación en http://${host}:${port}/api/docs`);
});
