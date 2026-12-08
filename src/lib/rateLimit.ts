interface RateLimitBucket {
  timestamps: number[];
}

declare global {
  var __artvaultOrderRateLimit: Map<string, RateLimitBucket> | undefined;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __artvaultOrderRateLimit?: Map<string, RateLimitBucket>;
};

const rateLimitStore =
  globalForRateLimit.__artvaultOrderRateLimit ?? new Map<string, RateLimitBucket>();

if (!globalForRateLimit.__artvaultOrderRateLimit) {
  globalForRateLimit.__artvaultOrderRateLimit = rateLimitStore;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const MAX_REQUESTS_PER_WINDOW = 5;

export function checkOrderRateLimit(identifier: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const key = identifier.trim() || "anonymous";
  const bucket = rateLimitStore.get(key) ?? { timestamps: [] };

  // Limpia timestamps fuera de la ventana de 15 minutos
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);

  if (bucket.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((WINDOW_MS - (now - oldest)) / 1000)
    );
    rateLimitStore.set(key, bucket);
    return { allowed: false, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  rateLimitStore.set(key, bucket);
  return { allowed: true };
}
