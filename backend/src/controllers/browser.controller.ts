import type { Request, Response } from "express";
import type { Server as SocketServer } from "socket.io";
import { v4 as uuidv4 } from "uuid";
import type { AppConfig } from "../types";
import { BrowserService } from "../services/browser.service";
import { DockerService } from "../services/docker.service";
import { sessionService } from "../services/session.service";
import { StreamService } from "../services/stream.service";
import { startBrowserSchema, stopBrowserSchema } from "../validators/schemas";

export class BrowserController {
  private readonly io: SocketServer;
  private readonly dockerService: DockerService;
  private readonly browserService: BrowserService;
  private readonly streamService: StreamService;
  private readonly config: AppConfig;
  private starting = false;

  constructor(
    io: SocketServer,
    config: AppConfig,
    dockerService: DockerService,
    browserService: BrowserService,
    streamService: StreamService,
  ) {
    this.io = io;
    this.config = config;
    this.dockerService = dockerService;
    this.browserService = browserService;
    this.streamService = streamService;
  }

  startBrowser = async (_req: Request, res: Response): Promise<void> => {
    if (this.starting) {
      res.status(409).json({ error: "Browser session is already starting." });
      return;
    }

    const parseResult = startBrowserSchema.safeParse({});
    if (!parseResult.success) {
      res.status(400).json({ error: "Invalid request.", details: parseResult.error.flatten() });
      return;
    }

    if (sessionService.getActiveCount() > 0) {
      res.status(409).json({
        error: "A browser session is already active. Stop it before starting a new one.",
      });
      return;
    }

    this.starting = true;
    const sessionId = uuidv4();
    let containerId: string | null = null;

    try {
      const containerInfo = await this.dockerService.startContainer(sessionId);
      containerId = containerInfo.containerId;

      const { browser, context, page } = await this.browserService.connectOverCdp(
        containerInfo.cdpHost,
        containerInfo.cdpPort,
      );

      sessionService.create({
        sessionId,
        browser,
        context,
        page,
        containerId: containerInfo.containerId,
        cdpPort: containerInfo.cdpPort,
        streamInterval: null,
        browserWidth: this.config.browserWidth,
        browserHeight: this.config.browserHeight,
        isStreaming: false,
        connectedSockets: new Set(),
        createdAt: new Date(),
      });

      res.status(200).json({
        sessionId,
        browserWidth: this.config.browserWidth,
        browserHeight: this.config.browserHeight,
      });
    } catch (error) {
      if (containerId) {
        await this.dockerService.stopContainer(containerId);
        await this.dockerService.removeContainer(containerId);
      }

      const message = error instanceof Error ? error.message : "Failed to start browser session.";
      res.status(500).json({ error: message });
    } finally {
      this.starting = false;
    }
  };

  stopBrowser = async (req: Request, res: Response): Promise<void> => {
    const parseResult = stopBrowserSchema.safeParse(req.body ?? {});
    if (!parseResult.success) {
      res.status(400).json({ error: "Invalid request.", details: parseResult.error.flatten() });
      return;
    }

    const sessionId = parseResult.data.sessionId;
    const sessions = sessionId
      ? [sessionService.get(sessionId)].filter(Boolean)
      : sessionService.getAll();

    if (sessions.length === 0) {
      res.status(404).json({ error: "No active browser session found." });
      return;
    }

    try {
      for (const session of sessions) {
        if (session) {
          this.io.to(session.sessionId).emit("session-ended", {
            sessionId: session.sessionId,
          });
          await this.destroySession(session.sessionId);
        }
      }
      res.status(200).json({ message: "Browser session stopped successfully." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to stop browser session.";
      res.status(500).json({ error: message });
    }
  };

  getStatus = async (_req: Request, res: Response): Promise<void> => {
    const sessions = sessionService.getAll();
    res.status(200).json({
      activeSessions: sessions.length,
      sessions: sessions.map((session) => ({
        sessionId: session.sessionId,
        isStreaming: session.isStreaming,
        connectedClients: session.connectedSockets.size,
        createdAt: session.createdAt,
        browserWidth: session.browserWidth,
        browserHeight: session.browserHeight,
      })),
    });
  };

  async destroySession(sessionId: string): Promise<void> {
    const session = sessionService.get(sessionId);
    if (!session) {
      return;
    }

    session.connectedSockets.clear();
    this.streamService.stopStreaming(sessionId);

    await this.browserService.destroyBrowser(session.browser);
    await this.dockerService.stopContainer(session.containerId);
    await this.dockerService.removeContainer(session.containerId);

    sessionService.delete(sessionId);
  }
}
