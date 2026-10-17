import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import authRoutes from "./routes/auth.routes";
import guideRoutes from "./routes/guides.routes";
import bookingRoutes from "./routes/bookings.routes";
import conversationRoutes from "./routes/conversations.routes";
import itineraryRoutes from "./routes/itineraries.routes";

/** Builds the Express app (without starting it), so tests can use it directly. */
export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/health", async (_req, res, next) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "connected" });
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/guides", guideRoutes);
  app.use("/api/bookings", bookingRoutes);
  app.use("/api/conversations", conversationRoutes);
  app.use("/api/itineraries", itineraryRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
