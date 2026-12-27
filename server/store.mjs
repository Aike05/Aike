import fs from "node:fs";
import path from "node:path";

const DEMO_TTL_MS = 24 * 60 * 60 * 1000;

export function emptyStore() {
  return { version: 1, users: [], sessions: [], plans: [], checkins: [] };
}

function normalizeLoaded(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyStore();
  return {
    version: 1,
    users: Array.isArray(parsed.users) ? parsed.users : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    checkins: Array.isArray(parsed.checkins) ? parsed.checkins : [],
  };
}

export function loadStore(dataFile) {
  try {
    const text = fs.readFileSync(dataFile, "utf8");
    return normalizeLoaded(JSON.parse(text));
  } catch {
    // Missing or corrupted primary file: start empty. Never recover from the tmp file.
    return emptyStore();
  }
}

function readStamp(dataFile) {
  try {
    const stat = fs.statSync(dataFile);
    return { mtimeMs: stat.mtimeMs, size: stat.size };
  } catch {
    return null;
  }
}

function sameStamp(left, right) {
  if (left === null || right === null) return left === right;
  return left.mtimeMs === right.mtimeMs && left.size === right.size;
}

export function writeStoreAtomic(dataFile, data) {
  const directory = path.dirname(dataFile);
  fs.mkdirSync(directory, { recursive: true });
  const tmpFile = `${dataFile}.tmp`;
  let fd;
  try {
    fd = fs.openSync(tmpFile, "w");
    fs.writeFileSync(fd, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmpFile, dataFile);
  } catch (error) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(tmpFile); } catch {}
    throw error;
  }
}

export class Store {
  constructor(dataFile, { onAfterWrite } = {}) {
    this.dataFile = path.resolve(dataFile);
    this.data = loadStore(this.dataFile);
    this.stamp = readStamp(this.dataFile);
    this.onAfterWrite = typeof onAfterWrite === "function" ? onAfterWrite : null;
  }

  // Tests and tooling may seed historical records by editing the JSON file
  // directly. Pick up such external edits without requiring a process restart.
  refreshFromDisk() {
    const stamp = readStamp(this.dataFile);
    if (sameStamp(stamp, this.stamp)) return false;
    this.data = loadStore(this.dataFile);
    this.stamp = stamp;
    return true;
  }

  transaction(mutator) {
    const draft = structuredClone(this.data);
    const result = mutator(draft);
    draft.version = 1;
    writeStoreAtomic(this.dataFile, draft);
    this.data = draft;
    this.stamp = readStamp(this.dataFile);
    // Optional durability layer (for example Railway Bucket S3 sync). Local behavior stays synchronous.
    if (this.onAfterWrite) this.onAfterWrite(`${JSON.stringify(draft, null, 2)}\n`);
    return result;
  }

  purgeExpired(nowMs = Date.now()) {
    const userIds = new Set(this.data.users.map((user) => user.id));
    const expiredDemoIds = new Set(
      this.data.users
        .filter((user) => user.isDemo && typeof user.demoCreatedAt === "string" && nowMs - Date.parse(user.demoCreatedAt) > DEMO_TTL_MS)
        .map((user) => user.id),
    );
    const removedPlanIds = new Set(this.data.plans.filter((plan) => expiredDemoIds.has(plan.userId)).map((plan) => plan.id));
    const hasExpiredSession = this.data.sessions.some((session) => {
      const expiresAt = Date.parse(session.expiresAt);
      return !(expiresAt > nowMs) || !userIds.has(session.userId) || expiredDemoIds.has(session.userId);
    });
    const hasRemovedPlan = this.data.plans.some((plan) => expiredDemoIds.has(plan.userId));
    const hasRemovedCheckin = this.data.checkins.some((checkin) => removedPlanIds.has(checkin.planId));
    if (!hasExpiredSession && !hasRemovedPlan && !hasRemovedCheckin && expiredDemoIds.size === 0) return false;
    this.transaction((draft) => {
      draft.users = draft.users.filter((user) => !expiredDemoIds.has(user.id));
      draft.sessions = draft.sessions.filter((session) => {
        const expiresAt = Date.parse(session.expiresAt);
        return expiresAt > nowMs && userIds.has(session.userId) && !expiredDemoIds.has(session.userId);
      });
      draft.plans = draft.plans.filter((plan) => !expiredDemoIds.has(plan.userId));
      draft.checkins = draft.checkins.filter((checkin) => !removedPlanIds.has(checkin.planId));
    });
    return true;
  }
}
