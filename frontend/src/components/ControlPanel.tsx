"use client";

interface ControlPanelProps {
  connectionStatus: string;
  sessionStatus: string;
  fps: number;
  sessionId: string | null;
  isLoading: boolean;
  error: string | null;
  onStart: () => void;
  onStop: () => void;
}

export function ControlPanel({
  connectionStatus,
  sessionStatus,
  fps,
  sessionId,
  isLoading,
  error,
  onStart,
  onStop,
}: ControlPanelProps) {
  return (
    <div className="rounded-xl border border-surface-border bg-surface-light p-6 shadow-lg">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Remote Browser Controller
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Control Chromium running inside Docker in real time
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onStart}
            disabled={isLoading || sessionStatus === "Active"}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? "Starting..." : "Start Browser"}
          </button>
          <button
            type="button"
            onClick={onStop}
            disabled={isLoading || sessionStatus !== "Active"}
            className="rounded-lg border border-red-500/50 bg-red-500/10 px-5 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Stop Browser
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatusCard label="Connection" value={connectionStatus} />
        <StatusCard label="Session" value={sessionStatus} />
        <StatusCard label="Stream FPS" value={sessionStatus === "Active" ? `${fps}` : "—"} />
        <StatusCard
          label="Session ID"
          value={sessionId ? `${sessionId.slice(0, 8)}...` : "—"}
        />
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
    </div>
  );
}

function StatusCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-surface-border bg-surface px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">{value}</p>
    </div>
  );
}
