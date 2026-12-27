import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const children = [];
function run(args, extraEnv = {}) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  children.push(child);
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error("子进程退出:", code);
      shutdown(code);
    }
  });
}
function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
run(["server/index.mjs"], { PORT: process.env.API_PORT || "8787" });
run([path.join(root, "node_modules", "vite", "bin", "vite.js"), "--host", "0.0.0.0", "--port", "5173"]);
