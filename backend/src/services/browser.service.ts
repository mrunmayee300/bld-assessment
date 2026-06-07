import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { AppConfig } from "../types";

export interface BrowserConnection {
  browser: Browser;
  context: BrowserContext;
  page: Page;
}

export class BrowserService {
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
  }

  async connectOverCdp(cdpHost: string, cdpPort: number): Promise<BrowserConnection> {
    const endpoint = `http://${cdpHost}:${cdpPort}`;

    let browser: Browser;
    try {
      browser = await chromium.connectOverCDP(endpoint, { timeout: 30000 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Failed to connect to Chromium via CDP: ${message}`);
    }

    const context = await this.createContext(browser);
    const page = await this.createPage(context);

    return { browser, context, page };
  }

  async createContext(browser: Browser): Promise<BrowserContext> {
    const existingContexts = browser.contexts();
    if (existingContexts.length > 0) {
      return existingContexts[0];
    }

    return browser.newContext({
      viewport: {
        width: this.config.browserWidth,
        height: this.config.browserHeight,
      },
    });
  }

  async createPage(context: BrowserContext): Promise<Page> {
    const pages = context.pages();
    if (pages.length > 0) {
      const page = pages[0];
      await page.setViewportSize({
        width: this.config.browserWidth,
        height: this.config.browserHeight,
      });
      const currentUrl = page.url();
      if (currentUrl === "about:blank" || currentUrl === "") {
        await page.goto("https://www.google.com", { waitUntil: "domcontentloaded" });
      }
      return page;
    }

    const page = await context.newPage();
    await page.goto("https://www.google.com", { waitUntil: "domcontentloaded" });
    return page;
  }

  async destroyBrowser(browser: Browser): Promise<void> {
    try {
      await browser.close();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.warn("Error closing browser:", message);
    }
  }
}
