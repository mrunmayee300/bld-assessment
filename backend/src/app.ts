import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import { createServer } from "http";
import { Server as SocketServer } from "socket.io";
import { BrowserController } from "./controllers/browser.controller";
import { createBrowserRoutes } from "./routes/browser.routes";
import { BrowserService } from "./services/browser.service";
import { DockerService } from "./services/docker.service";
import { sessionService } from "./services/session.service";
import { StreamService } from "./services/stream.service";
import { registerBrowserSockets } from "./sockets/browser.socket";
import type { AppConfig } from "./types";

function loadConfig(): AppConfig {
  const streamFps = parseInt(process.env.STREAM_FPS || "10", 10);

  return {
    port: parseInt(process.env.PORT || "4000", 10),
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
    chromiumImage: process.env.CHROMIUM_IMAGE || "remote-browser-chromium:latest",
    cdpHost: process.env.CDP_HOST || "127.0.0.1",
    browserWidth: parseInt(process.env.BROWSER_WIDTH || "1280", 10),
    browserHeight: parseInt(process.env.BROWSER_HEIGHT || "720", 10),
    streamFps: Math.min(Math.max(streamFps, 8), 15),
    streamQuality: parseInt(process.env.STREAM_QUALITY || "60", 10),
  };
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = express();
  const httpServer = createServer(app);

  const io = new SocketServer(httpServer, {
    cors: {
      origin: config.frontendUrl,
      methods: ["GET", "POST"],
    },
    maxHttpBufferSize: 5e6,
  });

  const dockerService = new DockerService(config);
  const browserService = new BrowserService(config);
  const streamIntervalMs = Math.round(1000 / config.streamFps);
  const streamService = new StreamService(io, streamIntervalMs, config.streamQuality);
  const browserController = new BrowserController(
    io,
    config,
    dockerService,
    browserService,
    streamService,
  );

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again later." },
  });

  app.use(
    cors({
      origin: config.frontendUrl,
      methods: ["GET", "POST"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use("/browser", apiLimiter, createBrowserRoutes(browserController));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  registerBrowserSockets(io, streamService, browserController);

  httpServer.listen(config.port, () => {
    console.log(`Backend server running on http://localhost:${config.port}`);
    console.log(`Frontend URL: ${config.frontendUrl}`);
    console.log(`Chromium image: ${config.chromiumImage}`);
    console.log(`Stream FPS target: ${config.streamFps}`);
  });

  const shutdown = async () => {
    console.log("Shutting down server...");

    const sessions = sessionService.getAll();
    for (const session of sessions) {
      await browserController.destroySession(session.sessionId);
    }

    httpServer.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
