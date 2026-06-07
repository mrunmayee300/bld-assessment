const { chromium } = require("playwright");
const { spawn } = require("child_process");

const VIEWPORT_WIDTH = parseInt(process.env.BROWSER_WIDTH || "1280", 10);
const VIEWPORT_HEIGHT = parseInt(process.env.BROWSER_HEIGHT || "720", 10);
const CDP_PUBLIC_PORT = parseInt(process.env.CDP_PORT || "9222", 10);
const CDP_INTERNAL_PORT = CDP_PUBLIC_PORT + 1;

function spawnProcess(command, args, label) {
  const child = spawn(command, args, { stdio: "ignore", detached: false });

  child.on("error", (error) => {
    console.error(`Failed to start ${label}:`, error);
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    if (signal !== "SIGTERM" && signal !== "SIGINT") {
      console.error(`${label} exited with code ${code ?? "unknown"} signal ${signal ?? "none"}`);
      process.exit(code ?? 1);
    }
  });

  return child;
}

async function main() {
  const executablePath = chromium.executablePath();

  const chrome = spawnProcess(
    executablePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      `--window-size=${VIEWPORT_WIDTH},${VIEWPORT_HEIGHT}`,
      `--remote-debugging-port=${CDP_INTERNAL_PORT}`,
      "--remote-debugging-address=127.0.0.1",
      "--remote-allow-origins=*",
      "about:blank",
    ],
    "Chromium",
  );

  await waitForCdp(`http://127.0.0.1:${CDP_INTERNAL_PORT}/json/version`);

  // Chrome binds CDP to 127.0.0.1 only; socat exposes it on 0.0.0.0 for Docker port mapping.
  const proxy = spawnProcess(
    "socat",
    [
      `TCP-LISTEN:${CDP_PUBLIC_PORT},bind=0.0.0.0,fork,reuseaddr`,
      `TCP:127.0.0.1:${CDP_INTERNAL_PORT}`,
    ],
    "CDP proxy",
  );

  const shutdown = () => {
    if (!chrome.killed) chrome.kill("SIGTERM");
    if (!proxy.killed) proxy.kill("SIGTERM");
    setTimeout(() => process.exit(0), 500);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  await new Promise(() => {});
}

async function waitForCdp(url, maxAttempts = 30) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Chromium still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Chromium CDP did not become ready.");
}

main().catch((error) => {
  console.error("Failed to launch Chromium:", error);
  process.exit(1);
});
