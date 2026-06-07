const DEFAULT_MAX_EVENTS_PER_SECOND = 120;

export function createSocketRateLimiter(maxEventsPerSecond = DEFAULT_MAX_EVENTS_PER_SECOND) {
  const eventCounts = new Map<string, { count: number; resetAt: number }>();

  return (socketId: string): boolean => {
    const now = Date.now();
    const entry = eventCounts.get(socketId);

    if (!entry || now >= entry.resetAt) {
      eventCounts.set(socketId, { count: 1, resetAt: now + 1000 });
      return true;
    }

    if (entry.count >= maxEventsPerSecond) {
      return false;
    }

    entry.count += 1;
    return true;
  };
}
