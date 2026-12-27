import crypto from "node:crypto";

export const SESSION_COOKIE = "xg_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return { passwordSalt: salt.toString("hex"), passwordHash: hash.toString("hex") };
}

export function verifyPassword(password, user) {
  try {
    if (!user || typeof user.passwordSalt !== "string" || typeof user.passwordHash !== "string") return false;
    const salt = Buffer.from(user.passwordSalt, "hex");
    const expected = Buffer.from(user.passwordHash, "hex");
    if (salt.length === 0 || expected.length !== 64) return false;
    const actual = crypto.scryptSync(password, salt, 64);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSessionRecord(data, userId, nowMs = Date.now()) {
  const token = crypto.randomBytes(32).toString("hex");
  const session = {
    tokenHash: hashToken(token),
    userId,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + SESSION_TTL_MS).toISOString(),
  };
  data.sessions.push(session);
  return { token, session };
}

export function readCookie(header, name) {
  if (typeof header !== "string" || header.length === 0) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    const value = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function isSecureRequest(req) {
  if (process.env.COOKIE_SECURE === "1") return true;
  if (req.secure) return true;
  const forwarded = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return forwarded === "https";
}

export function buildSessionCookie(token, nowMs = Date.now(), secure = false) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    `Expires=${new Date(nowMs + SESSION_TTL_MS).toUTCString()}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearCookie(secure = false) {
  const parts = [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function createLoginLimiter({ windowMs = 10 * 60 * 1000, maxFailures = 10 } = {}) {
  const attempts = new Map();
  function recentFor(key, now) {
    const previous = attempts.get(key) || [];
    const recent = previous.filter((time) => now - time < windowMs);
    if (recent.length === 0) attempts.delete(key);
    else attempts.set(key, recent);
    return recent;
  }
  return {
    check(key, now = Date.now()) {
      const recent = recentFor(key, now);
      if (recent.length < maxFailures) return { blocked: false, retryAfterMs: 0 };
      const oldest = recent[0];
      return { blocked: true, retryAfterMs: Math.max(0, windowMs - (now - oldest)) };
    },
    recordFailure(key, now = Date.now()) {
      const recent = recentFor(key, now);
      recent.push(now);
      attempts.set(key, recent);
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}
