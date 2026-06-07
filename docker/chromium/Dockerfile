FROM mcr.microsoft.com/playwright:v1.49.1-noble

WORKDIR /app

# Browsers are pre-installed in the base image; skip re-downloading.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

RUN apt-get update && apt-get install -y --no-install-recommends socat \
    && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install --omit=dev

COPY launch-browser.js .

ENV BROWSER_WIDTH=1280
ENV BROWSER_HEIGHT=720

EXPOSE 9222

CMD ["node", "launch-browser.js"]
