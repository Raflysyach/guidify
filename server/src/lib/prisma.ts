import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "../config/env";

/**
 * One shared Prisma client for the whole server.
 * Prisma 7 talks to MySQL through a driver adapter (the MariaDB driver is MySQL-compatible).
 */
function createPrismaClient() {
  const url = new URL(env.DATABASE_URL);
  // Cloud databases (Aiven, TiDB, ...) require an encrypted connection. Add `?ssl=true`
  // (or keep the provider's `ssl-mode=REQUIRED` / `sslaccept=...`) to the URL to turn it on.
  const wantsSsl = ["ssl", "ssl-mode", "sslmode", "sslaccept"].some((key) => {
    const value = url.searchParams.get(key)?.toLowerCase();
    return value !== undefined && value !== "false" && value !== "disabled";
  });
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    connectionLimit: 10,
    // MySQL 8 uses caching_sha2_password; this lets the driver fetch the server key locally.
    allowPublicKeyRetrieval: true,
    ...(wantsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  return new PrismaClient({ adapter });
}

// Reuse the client across hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}