import Docker from "dockerode";
import type { AppConfig } from "../types";

export interface ContainerInfo {
  containerId: string;
  cdpPort: number;
  cdpHost: string;
}

export class DockerService {
  private docker: Docker;
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
    this.docker = new Docker();
  }

  async checkDockerAvailable(): Promise<void> {
    try {
      await this.docker.ping();
    } catch {
      throw new Error(
        "Docker is not available. Ensure Docker Desktop is installed and running.",
      );
    }
  }

  async ensureImage(): Promise<void> {
    try {
      await this.docker.getImage(this.config.chromiumImage).inspect();
    } catch {
      throw new Error(
        `Chromium image "${this.config.chromiumImage}" not found. Run: npm run build:chromium`,
      );
    }
  }

  async startContainer(sessionId: string): Promise<ContainerInfo> {
    await this.checkDockerAvailable();
    await this.ensureImage();

    const container = await this.docker.createContainer({
      Image: this.config.chromiumImage,
      name: `remote-browser-${sessionId}`,
      Env: [
        `BROWSER_WIDTH=${this.config.browserWidth}`,
        `BROWSER_HEIGHT=${this.config.browserHeight}`,
      ],
      ExposedPorts: {
        "9222/tcp": {},
      },
      HostConfig: {
        AutoRemove: true,
        PortBindings: {
          "9222/tcp": [{ HostPort: "0" }],
        },
        Memory: 1024 * 1024 * 1024,
        NanoCpus: 2_000_000_000,
        ShmSize: 256 * 1024 * 1024,
      },
      Labels: {
        "remote-browser.session": sessionId,
        "remote-browser.managed": "true",
      },
    });

    await container.start();

    const portInfo = await this.resolveCdpPort(container);
    const cdpHost = this.config.cdpHost;

    await this.waitForCdpReady(cdpHost, portInfo.cdpPort);

    return {
      containerId: container.id,
      cdpPort: portInfo.cdpPort,
      cdpHost,
    };
  }

  async stopContainer(containerId: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      const inspectData = await container.inspect();

      if (inspectData.State.Running) {
        await container.stop({ t: 5 });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      if (!message.includes("no such container") && !message.includes("404")) {
        console.warn(`Failed to stop container ${containerId}:`, message);
      }
    }
  }

  async removeContainer(containerId: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      await container.remove({ force: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      if (!message.includes("no such container") && !message.includes("404")) {
        console.warn(`Failed to remove container ${containerId}:`, message);
      }
    }
  }

  private async resolveCdpPort(
    container: Docker.Container,
    maxAttempts = 10,
  ): Promise<{ cdpPort: number }> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const inspectData = await container.inspect();

      if (!inspectData.State.Running) {
        const logs = await this.getContainerLogs(container);
        throw new Error(
          `Chromium container exited before CDP port was mapped. Logs: ${logs}`,
        );
      }

      const portBinding = inspectData.NetworkSettings.Ports["9222/tcp"];
      const hostPort = portBinding?.[0]?.HostPort;

      if (hostPort) {
        return { cdpPort: parseInt(hostPort, 10) };
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    const logs = await this.getContainerLogs(container);
    await this.stopContainer(container.id);

    throw new Error(
      `Failed to obtain CDP port mapping for Chromium container. Logs: ${logs}`,
    );
  }

  private async getContainerLogs(container: Docker.Container): Promise<string> {
    try {
      const logStream = await container.logs({
        stdout: true,
        stderr: true,
        tail: 30,
      });

      const buffer = Buffer.isBuffer(logStream)
        ? logStream
        : Buffer.from(String(logStream));

      return buffer
        .toString("utf8")
        .replace(/[\x00-\x08]/g, "")
        .trim()
        .slice(-500) || "No logs available.";
    } catch {
      return "Unable to read container logs.";
    }
  }

  private async waitForCdpReady(host: string, port: number, maxAttempts = 30): Promise<void> {
    const url = `http://${host}:${port}/json/version`;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
        if (response.ok) {
          return;
        }
      } catch {
        // CDP not ready yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    throw new Error("Chromium container started but CDP endpoint did not become ready in time.");
  }
}
