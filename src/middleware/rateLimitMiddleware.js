// Lightweight in-memory rate limiter (placeholder; swap for express-rate-limit in production).
// Keyed by IP + route; sliding fixed-window per (windowMs).
const buckets = new Map();

const rateLimit = ({ windowMs = 60_000, max = 30, message = "Too many requests" } = {}) => {
  return (req, res, next) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || now - bucket.start > windowMs) {
      bucket = { start: now, count: 0 };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      return res.status(429).json({
        success: false,
        message,
        errors: [],
      });
    }
    next();
  };
};

module.exports = rateLimit;
