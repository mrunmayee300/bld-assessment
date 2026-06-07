"use client";

import { useCallback, useState } from "react";
import { BrowserViewer } from "@/components/BrowserViewer";
import { ControlPanel } from "@/components/ControlPanel";
import {
  useBrowserSocket,
  type BrowserFramePayload,
  type ConnectionStatus,
} from "@/hooks/useBrowserSocket";
import { startBrowser, stopBrowser } from "@/lib/api";

export default function HomePage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [browserWidth, setBrowserWidth] = useState(1280);
  const [browserHeight, setBrowserHeight] = useState(720);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestFrame, setLatestFrame] = useState<BrowserFramePayload | null>(null);

  const handleSessionEnded = useCallback(() => {
    setSessionId(null);
    setLatestFrame(null);
    setError(null);
  }, []);

  const handleSocketError = useCallback((message: string) => {
    setError(message);
  }, []);

  const { status, fps, emit } = useBrowserSocket({
    sessionId,
    onFrame: setLatestFrame,
    onSessionEnded: handleSessionEnded,
    onError: handleSocketError,
  });

  const connectionLabel: Record<ConnectionStatus, string> = {
    disconnected: "Disconnected",
    connecting: "Connecting...",
    connected: "Connected",
    error: "Error",
  };

  const handleStart = async () => {
    setIsLoading(true);
    setError(null);
    setLatestFrame(null);

    try {
      const result = await startBrowser();
      setSessionId(result.sessionId);
      setBrowserWidth(result.browserWidth);
      setBrowserHeight(result.browserHeight);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start browser";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStop = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await stopBrowser(sessionId ?? undefined);
      setSessionId(null);
      setLatestFrame(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to stop browser";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-surface to-slate-900 p-4 md:p-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <ControlPanel
          connectionStatus={connectionLabel[status]}
          sessionStatus={sessionId ? "Active" : "Inactive"}
          fps={fps}
          sessionId={sessionId}
          isLoading={isLoading}
          error={error}
          onStart={handleStart}
          onStop={handleStop}
        />

        <BrowserViewer
          sessionId={sessionId}
          browserWidth={browserWidth}
          browserHeight={browserHeight}
          frame={latestFrame}
          emit={emit}
        />

        <p className="text-center text-xs text-slate-500">
          Click the stream to focus, then type or use mouse to control the remote browser.
        </p>
      </div>
    </main>
  );
}
