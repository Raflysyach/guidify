import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

/**
 * Tests wipe tables, so they must NEVER use your development database.
 * They only run when server/.env.test exists (copy .env.test.example).
 */
const testEnvPath = path.resolve(__dirname, "../.env.test");
if (!fs.existsSync(testEnvPath)) {
  throw new Error("Missing server/.env.test — copy .env.test.example and point it to a separate test database.");
}
dotenv.config({ path: testEnvPath, override: true });
process.env.NODE_ENV = "test";

if (!/test/i.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("For safety, the test DATABASE_URL must contain the word 'test' (e.g. .../guidify_test).");
}
