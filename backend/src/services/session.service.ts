import type { BrowserSession } from "../types";

class SessionService {
  private sessions = new Map<string, BrowserSession>();

  create(session: BrowserSession): void {
    this.sessions.set(session.sessionId, session);
  }

  get(sessionId: string): BrowserSession | undefined {
    return this.sessions.get(sessionId);
  }

  has(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  delete(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  getAll(): BrowserSession[] {
    return Array.from(this.sessions.values());
  }

  getActiveCount(): number {
    return this.sessions.size;
  }
}

export const sessionService = new SessionService();
