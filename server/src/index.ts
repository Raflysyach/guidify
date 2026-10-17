import http from "node:http";
import { env } from "./config/env";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { createSocketServer } from "./realtime/socket";

const app = createApp();
const server = http.createServer(app);
const io = createSocketServer(server);

server.listen(env.PORT, () => {
  console.log(`Guidify API running on http://localhost:${env.PORT}`);
});

async function shutdown() {
  console.log("Shutting down...");
  io.close();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
