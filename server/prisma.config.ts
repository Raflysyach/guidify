import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // A placeholder lets `prisma generate` run during installs where no database is set
    // (e.g. the Vercel frontend build). Real commands use the value from .env / the host.
    url: process.env.DATABASE_URL ?? "mysql://placeholder:placeholder@localhost:3306/placeholder",
  },
});