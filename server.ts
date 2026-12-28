import { config } from "dotenv";
import { resolve } from "node:path";
import { createApp } from "./apps/api/src/app.ts";
import { openDatabase } from "./apps/api/src/db.ts";
import { seedDatabase } from "./apps/api/src/seed.ts";

config({ path: resolve(process.cwd(), ".env") });

const db = openDatabase();
seedDatabase(db, { resetDemo: false });
const demoCount = (db.prepare("SELECT COUNT(*) AS count FROM zones WHERE is_demo = 1").get() as { count: number }).count;
if (demoCount === 0) seedDatabase(db);

const app = createApp(db);

export default app;
