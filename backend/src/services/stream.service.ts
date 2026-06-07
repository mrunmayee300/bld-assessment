import type { Server as SocketServer } from "socket.io";
import { sessionService } from "./session.service";

export class StreamService {
  private readonly io: SocketServer;
  private readonly streamIntervalMs: number;
  private readonly streamQuality: number;
  private capturing = new Set<string>();

  constructor(io: SocketServer, streamIntervalMs: number, streamQuality: number) {
    this.io = io;
    this.streamIntervalMs = streamIntervalMs;
    this.streamQuality = streamQuality;
  }

  startStreaming(sessionId: string): void {
    const session = sessionService.get(sessionId);
    if (!session || session.isStreaming) {
      return;
    }

    session.isStreaming = true;

    const captureFrame = async () => {
      const currentSession = sessionService.get(sessionId);
      if (!currentSession || !currentSession.isStreaming) {
        return;
      }

      if (this.capturing.has(sessionId)) {
        return;
      }

      this.capturing.add(sessionId);

      try {
        const image = await currentSession.page.screenshot({
          type: "jpeg",
          quality: this.streamQuality,
          timeout: 5000,
        });

        this.io.to(sessionId).emit("browser-frame", {
          sessionId,
          frame: image.toString("base64"),
          width: currentSession.browserWidth,
          height: currentSession.browserHeight,
          timestamp: Date.now(),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        if (currentSession.isStreaming) {
          this.io.to(sessionId).emit("error", {
            sessionId,
            message: `Screenshot failed: ${message}`,
          });
        }
      } finally {
        this.capturing.delete(sessionId);
      }
    };

    session.streamInterval = setInterval(() => {
      void captureFrame();
    }, this.streamIntervalMs);

    void captureFrame();
  }

  stopStreaming(sessionId: string): void {
    const session = sessionService.get(sessionId);
    if (!session) {
      return;
    }

    session.isStreaming = false;

    if (session.streamInterval) {
      clearInterval(session.streamInterval);
      session.streamInterval = null;
    }

    this.capturing.delete(sessionId);
  }
}
