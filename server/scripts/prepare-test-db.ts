/**
 * Creates/updates the tables in the TEST database (from .env.test).
 * Run with:  npm run test:db
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const envPath = path.resolve(__dirname, "../.env.test");
if (!fs.existsSync(envPath)) {
  console.error("Missing server/.env.test — copy .env.test.example first.");
  process.exit(1);
}
const parsed = dotenv.parse(fs.readFileSync(envPath));
if (!/test/i.test(parsed.DATABASE_URL ?? "")) {
  console.error("The test DATABASE_URL must contain the word 'test'.");
  process.exit(1);
}

execSync("npx prisma db push --force-reset --accept-data-loss", {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: parsed.DATABASE_URL },
});
console.log("Test database is ready.");
