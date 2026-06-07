"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getSocketUrl } from "@/lib/api";

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

export interface BrowserFramePayload {
  sessionId: string;
  frame: string | ArrayBuffer | Uint8Array | number[];
  width: number;
  height: number;
  timestamp: number;
}

interface UseBrowserSocketOptions {
  sessionId: string | null;
  onFrame?: (payload: BrowserFramePayload) => void;
  onSessionEnded?: () => void;
  onError?: (message: string) => void;
}

export function useBrowserSocket({
  sessionId,
  onFrame,
  onSessionEnded,
  onError,
}: UseBrowserSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const sessionIdRef = useRef<string | null>(sessionId);
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [fps, setFps] = useState(0);
  const frameTimestamps = useRef<number[]>([]);

  sessionIdRef.current = sessionId;

  const updateFps = useCallback((timestamp: number) => {
    const now = timestamp;
    frameTimestamps.current.push(now);
    frameTimestamps.current = frameTimestamps.current.filter((t) => now - t <= 1000);
    setFps(frameTimestamps.current.length);
  }, []);

  const joinSession = useCallback((socket: Socket, id: string) => {
    setStatus("connecting");
    socket.emit("join-session", { sessionId: id });
  }, []);

  useEffect(() => {
    const socket = io(getSocketUrl(), {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setStatus("connected");
      const activeSessionId = sessionIdRef.current;
      if (activeSessionId) {
        joinSession(socket, activeSessionId);
      }
    });

    socket.on("disconnect", () => {
      setStatus("disconnected");
    });

    socket.on("connect_error", () => {
      setStatus("error");
      onError?.("Failed to connect to streaming server.");
    });

    socket.on("status", () => {
      setStatus("connected");
    });

    socket.on("browser-frame", (payload: BrowserFramePayload) => {
      updateFps(payload.timestamp);
      onFrame?.(payload);
    });

    socket.on("session-created", () => {
      setStatus("connected");
    });

    socket.on("session-ended", () => {
      onSessionEnded?.();
    });

    socket.on("error", (payload: { message?: string }) => {
      onError?.(payload.message || "An unknown error occurred.");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [onFrame, onSessionEnded, onError, updateFps, joinSession]);

  useEffect(() => {
    if (!sessionId || !socketRef.current) return;

    if (socketRef.current.connected) {
      joinSession(socketRef.current, sessionId);
    }
  }, [sessionId, joinSession]);

  const emit = useCallback((event: string, payload: Record<string, unknown>) => {
    socketRef.current?.emit(event, payload);
  }, []);

  return { status, fps, emit };
}
