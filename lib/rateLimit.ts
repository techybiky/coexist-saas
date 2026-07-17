// Best-effort in-memory, fixed-window rate limiter keyed by an arbitrary string (IP, user id, etc).
//
// Limitation: state is per server process. On a single long-running server this is enough to stop
// abusive scripts/DoS; on a multi-instance serverless deployment (e.g. Vercel with multiple regions/
// instances) each instance tracks its own counters, so the *effective* limit is roughly
// (limit * instance count) rather than a hard global cap. For a hard global limit in that environment,
// swap this for a shared store (e.g. Upstash Redis + @upstash/ratelimit) — the call sites below are
// already isolated behind `checkRateLimit()` so that swap only touches this file.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Periodically drop expired buckets so memory doesn't grow unbounded under sustained traffic.
const SWEEP_INTERVAL_MS = 5 * 60_000;
let lastSweep = Date.now();
function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  sweep(now);

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  const allowed = bucket.count <= limit;
  return { allowed, remaining: Math.max(0, limit - bucket.count), resetAt: bucket.resetAt };
}

export function getClientIp(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}
