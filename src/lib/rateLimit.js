export function createRateLimiter({ limit = 10, windowMs = 60 * 1000 } = {}) {
  const attempts = new Map();

  return {
    isAllowed(key) {
      const now = Date.now();
      const current = attempts.get(key);

      if (!current || current.expiresAt <= now) {
        attempts.set(key, { count: 1, expiresAt: now + windowMs });
        return true;
      }

      if (current.count >= limit) return false;

      current.count += 1;
      return true;
    },

    reset(key) {
      attempts.delete(key);
    }
  };
}
