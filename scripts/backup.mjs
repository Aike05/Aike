#!/usr/bin/env node
import path from "node:path";
import { backupStore } from "../server/backup.mjs";

const dataFile = path.resolve(process.env.DATA_FILE || "data/store.json");
const keep = Number(process.env.BACKUP_KEEP || 14);
try {
  const result = backupStore(dataFile, { keep });
  if (!result) {
    console.log("[Aike] 尚无数据文件，未生成备份。" );
    process.exit(0);
  }
  console.log(`[Aike] 备份完成：${result.file}（保留 ${result.total} 份）`);
} catch (error) {
  console.error("[Aike] 备份失败：", error?.message ?? error);
  process.exit(1);
}
