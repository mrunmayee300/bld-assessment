const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export interface StartBrowserResponse {
  sessionId: string;
  browserWidth: number;
  browserHeight: number;
}

export interface ApiError {
  error: string;
}

export async function startBrowser(): Promise<StartBrowserResponse> {
  const response = await fetch(`${API_URL}/browser/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error((data as ApiError).error || "Failed to start browser");
  }

  return data as StartBrowserResponse;
}

export async function stopBrowser(sessionId?: string): Promise<void> {
  const response = await fetch(`${API_URL}/browser/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sessionId ? { sessionId } : {}),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error((data as ApiError).error || "Failed to stop browser");
  }
}

export function getSocketUrl(): string {
  return process.env.NEXT_PUBLIC_WS_URL || API_URL;
}
