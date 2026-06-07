import type { Browser, BrowserContext, Page } from "playwright";
import type { Server as SocketServer } from "socket.io";

export interface BrowserSession {
  sessionId: string;
  browser: Browser;
  context: BrowserContext;
  page: Page;
  containerId: string;
  cdpPort: number;
  streamInterval: NodeJS.Timeout | null;
  browserWidth: number;
  browserHeight: number;
  isStreaming: boolean;
  connectedSockets: Set<string>;
  createdAt: Date;
}

export interface SessionCreateResult {
  sessionId: string;
  browserWidth: number;
  browserHeight: number;
}

export interface AppConfig {
  port: number;
  frontendUrl: string;
  chromiumImage: string;
  cdpHost: string;
  browserWidth: number;
  browserHeight: number;
  streamFps: number;
  streamQuality: number;
}

export interface AppContext {
  io: SocketServer;
  config: AppConfig;
}
