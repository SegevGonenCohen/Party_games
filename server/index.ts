import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";
import { setupRoutes } from "./routes.js";
import { setupSocket } from "./socket.js";
import { GameScheduler } from "./scheduler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const prisma = new PrismaClient();
export let gameScheduler: GameScheduler;

async function main() {
  // Ensure GameState singleton exists
  await prisma.gameState.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton", status: "waiting", message: "" },
  });

  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === "production" ? false : ["http://localhost:5173"],
      credentials: true,
    },
  });

  // Middleware
  app.use(
    helmet({
      contentSecurityPolicy: process.env.NODE_ENV === "production" ? undefined : false,
    })
  );
  app.use(compression());
  app.use(cors({ origin: process.env.NODE_ENV === "production" ? false : "http://localhost:5173", credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  // Rate limiting
  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api", apiLimiter);

  // Guess-specific stricter rate limit
  const guessLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api/guess", guessLimiter);

  // Setup routes and socket
  setupRoutes(app, io);
  setupSocket(io);

  // Initialize scheduler
  gameScheduler = new GameScheduler(io);

  // Check if game was running before restart
  const gameState = await prisma.gameState.findUnique({ where: { id: "singleton" } });
  if (gameState?.status === "running") {
    await gameScheduler.resume();
  }

  // Serve static files in production
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(__dirname, "..", "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = parseInt(process.env.PORT || "3000", 10);
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

main().catch(console.error);
