# Remote Browser Control System

A production-quality local application that lets you remotely control a Chromium browser running inside a Docker container from a modern web interface — a mini TeamViewer for browsers.

## Project Overview

This system streams a live view of a headless Chromium instance and forwards your mouse, keyboard, and scroll input in real time. Everything runs locally on your machine — no cloud deployment required.

**Workflow:**

1. Open the web UI at `http://localhost:3000`
2. Click **Start Browser**
3. Backend launches a dedicated Chromium Docker container
4. Playwright connects to Chromium via CDP (Chrome DevTools Protocol)
5. Browser frames stream to the frontend over WebSockets (~10 FPS)
6. Interact with the remote browser using mouse, keyboard, and scroll
7. Click **Stop Browser** to fully clean up all resources

## Architecture Diagram

```text
┌─────────────────────────────────────────────────────────────────────┐
│                         User Browser (localhost:3000)               │
│  ┌──────────────┐    REST API     ┌──────────────────────────────┐  │
│  │  Next.js UI  │ ──────────────► │  Express Backend (:4000)     │  │
│  │  Canvas View │ ◄────────────── │  Socket.IO + Session Manager │  │
│  └──────────────┘   WebSocket     └──────────────┬───────────────┘  │
└──────────────────────────────────────────────────┼──────────────────┘
                                                   │ dockerode
                                                   ▼
                                    ┌──────────────────────────────┐
                                    │  Chromium Container (Docker) │
                                    │  Playwright + Headless CDP   │
                                    └──────────────────────────────┘
```

## Folder Structure

```text
project-root/
├── frontend/                 # Next.js App Router UI
│   ├── src/
│   │   ├── app/              # Pages and layout
│   │   ├── components/       # BrowserViewer, ControlPanel
│   │   ├── hooks/            # useBrowserSocket
│   │   └── lib/              # API client
│   └── Dockerfile
│
├── backend/                  # Express + Socket.IO API
│   ├── src/
│   │   ├── routes/           # browser.routes.ts
│   │   ├── controllers/      # browser.controller.ts
│   │   ├── services/         # docker, browser, session, stream
│   │   ├── sockets/          # browser.socket.ts
│   │   ├── validators/       # Zod schemas
│   │   └── types/
│   └── Dockerfile
│
├── docker/
│   └── chromium/             # Playwright Chromium container
│       ├── Dockerfile
│       └── launch-browser.js
│
├── docker-compose.yml
└── README.md
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS, Socket.IO Client |
| Backend | Node.js, Express, TypeScript, Socket.IO |
| Automation | Playwright (CDP connection) |
| Containers | Docker, Docker Compose, dockerode |
| Streaming | WebSockets (JPEG frames @ 8–15 FPS) |
| Validation | Zod |
| Security | Rate limiting, input validation, session isolation |

## Prerequisites

- **Node.js** 20+ and npm
- **Docker Desktop** installed and running
- Windows, macOS, or Linux

## Installation Steps

```bash
# 1. Clone or navigate to the project
cd browser

# 2. Install root dependencies (concurrently for dev script)
npm install

# 3. Install frontend and backend dependencies
npm run install:all

# 4. Build the Chromium Docker image (required once)
docker build -t remote-browser-chromium:latest ./docker/chromium
```

## Docker Setup

### Build Chromium Image

```bash
docker build -t remote-browser-chromium:latest ./docker/chromium
```

Or via Compose profile:

```bash
docker compose --profile build-only build chromium
```

### Run with Docker Compose

```bash
# Ensure Chromium image is built first
docker build -t remote-browser-chromium:latest ./docker/chromium

# Start frontend + backend
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend: http://localhost:4000

> **Note:** The backend container mounts the Docker socket to spawn per-session Chromium containers on the host. `CDP_HOST=host.docker.internal` allows the backend to reach container port mappings on the host.

## Running the Project (Local Dev)

Recommended for development:

```bash
# Terminal 1 — ensure Docker Desktop is running
docker build -t remote-browser-chromium:latest ./docker/chromium

# Terminal 2 — start both services
npm run dev
```

Or separately:

```bash
npm run dev --prefix backend    # http://localhost:4000
npm run dev --prefix frontend   # http://localhost:3000
```

## API Documentation

### `POST /browser/start`

Starts a new browser session.

**Request body:** `{}`

**Response:**
```json
{
  "sessionId": "abc123-...",
  "browserWidth": 1280,
  "browserHeight": 720
}
```

### `POST /browser/stop`

Stops the active browser session.

**Request body:**
```json
{
  "sessionId": "optional-uuid"
}
```

**Response:**
```json
{
  "message": "Browser session stopped successfully."
}
```

### `GET /browser/status`

Returns active session information.

### `GET /health`

Health check endpoint.

## Socket Events

### Server → Client

| Event | Description |
|-------|-------------|
| `browser-frame` | JPEG screenshot frame `{ sessionId, frame, width, height, timestamp }` |
| `session-created` | Session joined successfully |
| `session-ended` | Session terminated |
| `status` | Connection status message |
| `error` | Error notification |

### Client → Server

| Event | Payload |
|-------|---------|
| `join-session` | `{ sessionId }` |
| `mouse-move` | `{ sessionId, x, y }` |
| `mouse-click` | `{ sessionId, x, y, button? }` |
| `mouse-down` | `{ sessionId, x, y, button? }` |
| `mouse-up` | `{ sessionId, x, y, button? }` |
| `mouse-dblclick` | `{ sessionId, x, y }` |
| `wheel` | `{ sessionId, deltaX?, deltaY, x?, y? }` |
| `keydown` | `{ sessionId, key }` |
| `keyup` | `{ sessionId, key }` |

Coordinates are scaled on the frontend:

```ts
actualX = clientX * (browserWidth / canvasWidth);
actualY = clientY * (browserHeight / canvasHeight);
```

## Troubleshooting

### Docker not available
**Error:** `Docker is not available`
- Ensure Docker Desktop is installed and running
- Restart Docker Desktop and try again

### Chromium image not found
**Error:** `Chromium image "remote-browser-chromium:latest" not found`
```bash
docker build -t remote-browser-chromium:latest ./docker/chromium
```

### CDP connection timeout
**Error:** `Chromium container started but CDP endpoint did not become ready`
- Wait a few seconds and retry
- Check container logs: `docker logs <container-id>`
- Ensure port 9222 is not blocked

### No frames appearing
- Confirm backend is running on port 4000
- Check browser console for Socket.IO connection errors
- Verify `NEXT_PUBLIC_WS_URL` points to the backend

### Clicks are misaligned
- The UI auto-scales coordinates based on canvas vs browser dimensions
- Resize the window and click the canvas to refocus

### Windows-specific
- Docker Desktop must use the WSL2 or Hyper-V backend
- Allow Docker Desktop through the firewall

## Environment Variables

### Backend

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | Server port |
| `FRONTEND_URL` | `http://localhost:3000` | CORS origin |
| `CHROMIUM_IMAGE` | `remote-browser-chromium:latest` | Docker image name |
| `CDP_HOST` | `127.0.0.1` | Host to reach CDP port |
| `BROWSER_WIDTH` | `1280` | Viewport width |
| `BROWSER_HEIGHT` | `720` | Viewport height |
| `STREAM_FPS` | `10` | Target FPS (8–15) |
| `STREAM_QUALITY` | `60` | JPEG quality (1–100) |

### Frontend

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | REST API base URL |
| `NEXT_PUBLIC_WS_URL` | `http://localhost:4000` | Socket.IO server URL |

## Future Improvements

- [ ] Multi-session support with session picker
- [ ] URL navigation bar in the UI
- [ ] Clipboard sync between local and remote browser
- [ ] WebRTC video streaming for lower latency
- [ ] Authentication for multi-user environments
- [ ] File upload support into remote browser
- [ ] Session recording and playback
- [ ] Mobile touch event support
- [ ] Kubernetes deployment manifests

## License

MIT
