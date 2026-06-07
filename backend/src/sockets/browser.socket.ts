import type { Server as SocketServer, Socket } from "socket.io";
import type { BrowserController } from "../controllers/browser.controller";
import { createSocketRateLimiter } from "../middleware/socketRateLimit";
import { sessionService } from "../services/session.service";
import type { StreamService } from "../services/stream.service";
import {
  joinSessionSchema,
  keydownSchema,
  keyupSchema,
  mouseClickSchema,
  mouseDblClickSchema,
  mouseDownSchema,
  mouseMoveSchema,
  mouseUpSchema,
  wheelSchema,
} from "../validators/schemas";

export function registerBrowserSockets(
  io: SocketServer,
  streamService: StreamService,
  browserController: BrowserController,
): void {
  const checkRateLimit = createSocketRateLimiter();

  const guard = (socket: Socket, handler: () => void | Promise<void>): void => {
    if (!checkRateLimit(socket.id)) {
      socket.emit("error", { message: "Rate limit exceeded. Slow down input events." });
      return;
    }
    void handler();
  };

  io.on("connection", (socket: Socket) => {
    let activeSessionId: string | null = null;

    socket.emit("status", { connected: true, message: "Connected to remote browser server." });

    socket.on("join-session", async (payload: unknown) => {
      const parsed = joinSessionSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit("error", { message: "Invalid join-session payload." });
        return;
      }

      const { sessionId } = parsed.data;
      const session = sessionService.get(sessionId);

      if (!session) {
        socket.emit("error", { sessionId, message: "Session not found or expired." });
        return;
      }

      if (activeSessionId && activeSessionId !== sessionId) {
        const previousSession = sessionService.get(activeSessionId);
        previousSession?.connectedSockets.delete(socket.id);
        socket.leave(activeSessionId);
      }

      activeSessionId = sessionId;
      socket.join(sessionId);
      session.connectedSockets.add(socket.id);

      socket.emit("session-created", {
        sessionId,
        browserWidth: session.browserWidth,
        browserHeight: session.browserHeight,
      });

      streamService.startStreaming(sessionId);
    });

    socket.on("mouse-move", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = mouseMoveSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.mouse.move(parsed.data.x, parsed.data.y);
        } catch {
          // Page may be navigating.
        }
      });
    });

    socket.on("mouse-click", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = mouseClickSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.mouse.click(parsed.data.x, parsed.data.y, {
            button: parsed.data.button,
          });
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("mouse-down", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = mouseDownSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.mouse.move(parsed.data.x, parsed.data.y);
          await session.page.mouse.down({ button: parsed.data.button });
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("mouse-up", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = mouseUpSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.mouse.move(parsed.data.x, parsed.data.y);
          await session.page.mouse.up({ button: parsed.data.button });
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("mouse-dblclick", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = mouseDblClickSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.mouse.dblclick(parsed.data.x, parsed.data.y);
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("wheel", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = wheelSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          if (parsed.data.x !== undefined && parsed.data.y !== undefined) {
            await session.page.mouse.move(parsed.data.x, parsed.data.y);
          }
          await session.page.mouse.wheel(parsed.data.deltaX, parsed.data.deltaY);
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("keydown", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = keydownSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.keyboard.down(parsed.data.key);
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("keyup", (payload: unknown) => {
      guard(socket, async () => {
        const parsed = keyupSchema.safeParse(payload);
        if (!parsed.success) return;

        const session = sessionService.get(parsed.data.sessionId);
        if (!session) return;

        try {
          await session.page.keyboard.up(parsed.data.key);
        } catch {
          // Ignore transient interaction errors.
        }
      });
    });

    socket.on("disconnect", async () => {
      if (!activeSessionId) return;

      const session = sessionService.get(activeSessionId);
      if (!session) return;

      session.connectedSockets.delete(socket.id);

      if (session.connectedSockets.size === 0) {
        streamService.stopStreaming(activeSessionId);
        io.to(activeSessionId).emit("session-ended", { sessionId: activeSessionId });
        await browserController.destroySession(activeSessionId);
      }
    });
  });
}
