import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from './auth';

interface Bucket {
  timestamps: number[];
}

export function createSlidingWindowRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  minIntervalMs?: number;
  keyPrefix: string;
  message: string;
}) {
  const buckets = new Map<string, Bucket>();

  // Periodically prune stale entries
  const pruneInterval = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, bucket] of buckets.entries()) {
      const fresh = bucket.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else bucket.timestamps = fresh;
    }
  }, Math.max(30000, options.windowMs));
  pruneInterval.unref?.();

  return (req: AuthenticatedRequest | Request, res: Response, next: NextFunction): void => {
    const authUser = (req as AuthenticatedRequest).user;
    const key = `${options.keyPrefix}:${authUser ? authUser.userId : req.ip || 'anon'}`;
    const now = Date.now();
    const windowStart = now - options.windowMs;

    const existing = buckets.get(key) || { timestamps: [] };
    existing.timestamps = existing.timestamps.filter((t) => t > windowStart);

    // Optional minimum cooldown between consecutive messages
    if (options.minIntervalMs && existing.timestamps.length > 0) {
      const lastTs = existing.timestamps[existing.timestamps.length - 1];
      const elapsed = now - lastTs;
      if (elapsed < options.minIntervalMs) {
        const retryAfterSeconds = Math.ceil((options.minIntervalMs - elapsed) / 1000);
        res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(429).json({
          error: `Slow down! Please wait ${retryAfterSeconds}s before sending another message.`,
          retryAfterSeconds,
        });
        return;
      }
    }

    if (existing.timestamps.length >= options.maxRequests) {
      const oldest = existing.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds,
      });
      return;
    }

    existing.timestamps.push(now);
    buckets.set(key, existing);
    next();
  };
}
