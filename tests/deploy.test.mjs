import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backupStore, restoreStore } from "../server/backup.mjs";

function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aike-deploy-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dataFile = path.join(dir, "store.json");
  const backupsDir = path.join(dir, "backups");
  return { dir, dataFile, backupsDir };
}
const snapshot = (label) => JSON.stringify({ version: 1, users: [{ id: label }], sessions: [], plans: [], checkins: [], label });

test("持久卷备份：时间戳快照、内容校验与保留上限", (t) => {
  const { dataFile, backupsDir } = workspace(t);
  assert.equal(backupStore(dataFile, { backupsDir, keep: 2 }), null, "a missing store should simply skip");
  const times = [new Date("2026-12-27T01:00:00.000Z"), new Date("2026-12-28T01:00:00.000Z"), new Date("2026-12-29T01:00:00.000Z")];
  times.forEach((now, index) => {
    fs.writeFileSync(dataFile, snapshot("v" + (index + 1)), "utf8");
    const result = backupStore(dataFile, { backupsDir, keep: 2, now });
    assert.ok(result.file.endsWith(".json"));
    assert.equal(JSON.parse(fs.readFileSync(result.file, "utf8")).label, "v" + (index + 1));
  });
  const names = fs.readdirSync(backupsDir).sort();
  assert.equal(names.length, 2, "old snapshots beyond keep must be pruned");
  assert.match(names[0], /^store-2026-12-28/);
  assert.match(names[1], /^store-2026-12-29/);
  assert.deepEqual(fs.readdirSync(backupsDir).filter((name) => name.endsWith(".tmp")), []);
});

test("持久卷备份：脏数据不会覆盖或污染快照集", (t) => {
  const { dataFile, backupsDir } = workspace(t);
  fs.writeFileSync(dataFile, snapshot("good"), "utf8");
  const first = backupStore(dataFile, { backupsDir, now: new Date("2026-12-27T01:00:00.000Z"), keep: 2 });
  assert.ok(first.file);
  fs.writeFileSync(dataFile, "{ not valid json", "utf8");
  assert.throws(() => backupStore(dataFile, { backupsDir, keep: 2, now: new Date("2026-12-28T01:00:00.000Z") }), SyntaxError);
  fs.writeFileSync(dataFile, JSON.stringify({ hello: "world" }), "utf8");
  assert.throws(() => backupStore(dataFile, { backupsDir, keep: 2, now: new Date("2026-12-28T01:00:00.000Z") }), /Aike snapshot/);
  assert.equal(fs.readdirSync(backupsDir).length, 1);
  assert.equal(JSON.parse(fs.readFileSync(first.file, "utf8")).label, "good");
});

test("持久卷恢复：先保全当前数据，再原子还原历史快照", (t) => {
  const { dataFile, backupsDir } = workspace(t);
  fs.writeFileSync(dataFile, snapshot("first"), "utf8");
  const old = backupStore(dataFile, { backupsDir, now: new Date("2026-12-27T01:00:00.000Z"), keep: 5 });
  fs.writeFileSync(dataFile, snapshot("current"), "utf8");
  const restored = restoreStore(dataFile, old.file, { backupsDir, keep: 5, now: new Date("2026-12-29T01:00:00.000Z") });
  assert.equal(JSON.parse(fs.readFileSync(dataFile, "utf8")).label, "first");
  assert.ok(restored.safety && fs.existsSync(restored.safety));
  assert.equal(JSON.parse(fs.readFileSync(restored.safety, "utf8")).label, "current");
  assert.throws(() => restoreStore(dataFile, path.join(backupsDir, "missing.json"), { backupsDir }));
  assert.equal(JSON.parse(fs.readFileSync(dataFile, "utf8")).label, "first", "failed restore must leave current data untouched");
  assert.deepEqual(fs.readdirSync(path.dirname(dataFile)).filter((name) => name.includes(".restore.tmp")), []);
});
