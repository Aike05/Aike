#!/usr/bin/env node
import path from "node:path";
import { restoreStore } from "../server/backup.mjs";

const dataFile = path.resolve(process.env.DATA_FILE || "data/store.json");
const snapshot = process.argv[2];
if (!snapshot) {
  console.error("用法：node scripts/restore.mjs /data/backups/store-<时间>.json");
  process.exit(2);
}
try {
  const result = restoreStore(dataFile, snapshot, { keep: Number(process.env.BACKUP_KEEP || 14) });
  console.log(`[Aike] 已恢复：${result.file}`);
  if (result.safety) console.log(`[Aike] 恢复前的数据已另存为：${result.safety}`);
} catch (error) {
  console.error("[Aike] 恢复失败：", error?.message ?? error);
  process.exit(1);
}
