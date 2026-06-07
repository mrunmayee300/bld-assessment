"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserFramePayload } from "@/hooks/useBrowserSocket";

interface BrowserViewerProps {
  sessionId: string | null;
  browserWidth: number;
  browserHeight: number;
  frame: BrowserFramePayload | null;
  emit: (event: string, payload: Record<string, unknown>) => void;
}

function frameToBlob(rawFrame: BrowserFramePayload["frame"]): Blob | null {
  if (typeof rawFrame === "string") {
    const binary = atob(rawFrame);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: "image/jpeg" });
  }

  if (rawFrame instanceof ArrayBuffer) {
    return new Blob([rawFrame], { type: "image/jpeg" });
  }

  if (rawFrame instanceof Uint8Array) {
    return new Blob([rawFrame], { type: "image/jpeg" });
  }

  if (
    typeof rawFrame === "object" &&
    rawFrame !== null &&
    "type" in rawFrame &&
    (rawFrame as { type: string }).type === "Buffer" &&
    "data" in rawFrame &&
    Array.isArray((rawFrame as { data: number[] }).data)
  ) {
    return new Blob([Uint8Array.from((rawFrame as { data: number[] }).data)], {
      type: "image/jpeg",
    });
  }

  if (Array.isArray(rawFrame)) {
    return new Blob([Uint8Array.from(rawFrame)], { type: "image/jpeg" });
  }

  return null;
}

export function BrowserViewer({
  sessionId,
  browserWidth,
  browserHeight,
  frame,
  emit,
}: BrowserViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [hasFrame, setHasFrame] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);

  const scaleCoordinates = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };

      const rect = canvas.getBoundingClientRect();
      const scaleX = browserWidth / rect.width;
      const scaleY = browserHeight / rect.height;

      return {
        x: Math.round((clientX - rect.left) * scaleX),
        y: Math.round((clientY - rect.top) * scaleY),
      };
    },
    [browserWidth, browserHeight],
  );

  useEffect(() => {
    if (!frame) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const blob = frameToBlob(frame.frame);
    if (!blob) {
      setFrameError("Received an invalid browser frame.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const image = new Image();

    image.onload = () => {
      if (canvas.width !== frame.width || canvas.height !== frame.height) {
        canvas.width = frame.width;
        canvas.height = frame.height;
      }
      ctx.drawImage(image, 0, 0);
      URL.revokeObjectURL(url);
      setHasFrame(true);
      setFrameError(null);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      setFrameError("Failed to decode browser frame.");
    };

    image.src = url;
  }, [frame]);

  useEffect(() => {
    if (!sessionId) {
      setHasFrame(false);
      setFrameError(null);
    }
  }, [sessionId]);

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setDisplaySize({ width: Math.round(width), height: Math.round(height) });
      }
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  const handleMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("mouse-move", { sessionId, x, y });
  };

  const handleMouseDown = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("mouse-down", { sessionId, x, y, button: "left" });
  };

  const handleMouseUp = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("mouse-up", { sessionId, x, y, button: "left" });
  };

  const handleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("mouse-click", { sessionId, x, y, button: "left" });
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("mouse-dblclick", { sessionId, x, y });
  };

  const handleWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    event.preventDefault();
    const { x, y } = scaleCoordinates(event.clientX, event.clientY);
    emit("wheel", {
      sessionId,
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      x,
      y,
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    event.preventDefault();
    emit("keydown", { sessionId, key: event.key });
  };

  const handleKeyUp = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!sessionId) return;
    event.preventDefault();
    emit("keyup", { sessionId, key: event.key });
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-xl border border-surface-border bg-black shadow-inner"
    >
      {!sessionId && (
        <div className="flex aspect-video items-center justify-center text-slate-500">
          Click &quot;Start Browser&quot; to begin streaming
        </div>
      )}

      {sessionId && !hasFrame && (
        <div className="flex aspect-video items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-600 border-t-accent" />
            <p className="text-sm text-slate-400">Waiting for browser stream...</p>
            {frameError && (
              <p className="text-sm text-red-400">{frameError}</p>
            )}
          </div>
        </div>
      )}

      <canvas
        ref={canvasRef}
        tabIndex={sessionId ? 0 : -1}
        className={`w-full cursor-crosshair outline-none focus:ring-2 focus:ring-accent/50 ${
          sessionId && hasFrame ? "block" : "hidden"
        }`}
        style={{
          aspectRatio: `${browserWidth} / ${browserHeight}`,
          maxHeight: "70vh",
        }}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        aria-label="Remote browser stream"
      />

      {sessionId && hasFrame && (
        <div className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-1 text-xs text-slate-300">
          {browserWidth}×{browserHeight} → {displaySize.width}×{displaySize.height}
        </div>
      )}
    </div>
  );
}
