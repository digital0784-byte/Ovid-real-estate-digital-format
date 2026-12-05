import type { NextFunction, Request, Response } from "express";

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyFn?: (req: Request) => string;
  name?: string;
  now?: () => number;
  maxKeys?: number;
}

export function createRateLimiter(opts: RateLimiterOptions) {
  const now = opts.now ?? Date.now;
  const maxKeys = opts.maxKeys ?? 10000;
  const buckets = new Map<string, number[]>();
  let lastSweep = now();

  const sweep = (t: number) => {
    if (t - lastSweep < opts.windowMs && buckets.size < maxKeys) return;
    lastSweep = t;
    for (const [key, stamps] of buckets) {
      const fresh = stamps.filter((s) => t - s < opts.windowMs);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
    if (buckets.size >= maxKeys) {
      const overflow = buckets.size - maxKeys + 1;
      let i = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        if (++i >= overflow) break;
      }
    }
  };

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const t = now();
    sweep(t);
    const key = opts.keyFn ? opts.keyFn(req) : String(req.ip || "unknown");
    const fresh = (buckets.get(key) || []).filter((s) => t - s < opts.windowMs);
    if (fresh.length >= opts.max) {
      const oldest = fresh[0] ?? t;
      const retryAfterSec = Math.max(1, Math.ceil((opts.windowMs - (t - oldest)) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: "rate_limit_exceeded",
        message: opts.name
          ? `Too many ${opts.name} requests. Please try again in ${retryAfterSec}s.`
          : `Too many requests. Please try again in ${retryAfterSec}s.`,
      });
    }
    fresh.push(t);
    buckets.set(key, fresh);
    return next();
  };

  return Object.assign(middleware, { _size: () => buckets.size });
}
