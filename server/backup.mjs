import fs from "node:fs";
import path from "node:path";

/** Copy the JSON store into a timestamped, validated snapshot and prune old snapshots. */
export function backupStore(dataFile, { backupsDir, keep = 30, now = new Date() } = {}) {
  const source = path.resolve(dataFile);
  let text;
  try {
    text = fs.readFileSync(source, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
  // Never rotate a corrupt snapshot into the backup set.
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.users)) {
    throw new Error("store JSON does not look like an Aike snapshot");
  }
  const directory = path.resolve(backupsDir || path.join(path.dirname(source), "backups"));
  fs.mkdirSync(directory, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  let target = path.join(directory, `store-${stamp}.json`);
  for (let suffix = 1; fs.existsSync(target); suffix += 1) {
    target = path.join(directory, `store-${stamp}-${suffix}.json`);
  }
  const temp = `${target}.tmp`;
  try {
    fs.writeFileSync(temp, text, { encoding: "utf8", flag: "wx" });
    fs.renameSync(temp, target);
  } catch (error) {
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
  const maxSnapshots = Math.max(1, Number.isFinite(Number(keep)) ? Math.floor(Number(keep)) : 30);
  const snapshots = fs.readdirSync(directory).filter((name) => /^store-.*\.json$/.test(name)).sort();
  const removed = [];
  for (const name of snapshots.slice(0, Math.max(0, snapshots.length - maxSnapshots))) {
    try { fs.unlinkSync(path.join(directory, name)); removed.push(name); } catch {}
  }
  return { file: target, removed, total: Math.min(snapshots.length, maxSnapshots) };
}

/** Restore a snapshot after validating it; a safety snapshot of the current store is taken first when present. */
export function restoreStore(dataFile, snapshotFile, { backupsDir, keep = 30, now = new Date() } = {}) {
  const source = path.resolve(dataFile);
  const snapshot = path.resolve(snapshotFile);
  const text = fs.readFileSync(snapshot, "utf8");
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.users)) throw new Error("not an Aike snapshot");
  let safety = null;
  if (fs.existsSync(source)) {
    const result = backupStore(source, { backupsDir, keep, now });
    safety = result?.file ?? null;
  }
  fs.mkdirSync(path.dirname(source), { recursive: true });
  const temp = `${source}.restore.tmp`;
  try {
    fs.writeFileSync(temp, text, { encoding: "utf8", flag: "w" });
    fs.renameSync(temp, source);
  } catch (error) {
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
  return { file: source, safety, snapshot };
}

/** Schedule lightweight daily snapshots inside the app process (no external cron needed). */
export function startBackupSchedule(dataFile, { intervalHours, keep, logger = console, onSnapshot } = {}) {
  const parsedHours = Number(intervalHours ?? process.env.BACKUP_INTERVAL_HOURS ?? 24);
  const parsedKeep = Number(keep ?? process.env.BACKUP_KEEP ?? 14);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0) return () => {};
  const everyMs = Math.min(parsedHours, 24 * 30) * 60 * 60 * 1000;
  const run = (reason) => {
    try {
      const result = backupStore(dataFile, { keep: parsedKeep });
      if (result) {
        logger.log(`[Aike] 自动备份（${reason}）：${result.file}`);
        if (typeof onSnapshot === "function") {
          Promise.resolve()
            .then(() => onSnapshot(fs.readFileSync(result.file, "utf8")))
            .catch((error) => logger.error("[Aike] 远程备份上传失败：", error?.message ?? error));
        }
      }
    } catch (error) {
      logger.error("[Aike] 自动备份失败：", error?.message ?? error);
    }
  };
  const timer = setInterval(() => run("定时"), everyMs);
  timer.unref?.();
  const firstTimer = setTimeout(() => run("启动检查点"), 60 * 1000);
  firstTimer.unref?.();
  return () => { clearInterval(timer); clearTimeout(firstTimer); };
}
