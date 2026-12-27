import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server/index.mjs";
import { addDays, getShanghaiToday, isoAtUtc } from "../server/dates.mjs";

export function makeTempWorkspace(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "aike-api-"));
  t.after(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}

export async function startServer(t, options = {}) {
  const app = createApp(options);
  // Pick a high local port outside fetch's blocked-port list. OS-assigned
  // ephemeral ports occasionally land on ports such as 6000 or 10080, which
  // undici refuses to fetch even though the local server is healthy.
  let server = null;
  for (let attempt = 0; attempt < 30 && !server; attempt += 1) {
    const port = 39000 + Math.floor(Math.random() * 900);
    try {
      server = await new Promise((resolve, reject) => {
        const instance = app.listen(port, "127.0.0.1", () => resolve(instance));
        instance.once("error", reject);
      });
    } catch (error) {
      if (error?.code !== "EADDRINUSE") throw error;
    }
  }
  if (!server) throw new Error("无法为 API 测试服务分配本地端口");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await new Promise((resolve) => {
      server.close(() => resolve());
      if (typeof server.closeAllConnections === "function") server.closeAllConnections();
    });
  };
  t.after(close);
  return { app, server, baseUrl, close };
}

export function createClient(getBaseUrl) {
  const jar = new Map();
  async function request(method, pathname, options = {}) {
    const baseUrl = typeof getBaseUrl === "function" ? getBaseUrl() : getBaseUrl;
    const headers = { ...(options.headers || {}) };
    let body;
    if (Object.hasOwn(options, "rawBody")) {
      body = options.rawBody;
    } else if (Object.hasOwn(options, "body") && options.body !== undefined) {
      body = JSON.stringify(options.body);
      if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) headers["content-type"] = "application/json";
    }
    if (!Object.keys(headers).some((key) => key.toLowerCase() === "cookie") && jar.size > 0) {
      headers.cookie = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
    }
    if (options.noCookie) delete headers.cookie;
    if (options.accept && !Object.keys(headers).some((key) => key.toLowerCase() === "accept")) headers.accept = options.accept;
    const response = await fetch(new URL(pathname, baseUrl), {
      method,
      headers,
      body,
      redirect: "manual",
    });
    const setCookies = typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : (response.headers.get("set-cookie") ? [response.headers.get("set-cookie")] : []);
    for (const cookie of setCookies) {
      const pair = cookie.split(";")[0];
      const index = pair.indexOf("=");
      if (index < 0) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (/max-age=0/i.test(cookie) || value === "") jar.delete(name);
      else jar.set(name, value);
    }
    const text = await response.text();
    let json = null;
    if (text.length > 0) {
      try { json = JSON.parse(text); } catch { json = null; }
    }
    return { status: response.status, ok: response.ok, headers: response.headers, setCookies, text, json, body: json };
  }
  return {
    request,
    get: (pathname, options) => request("GET", pathname, options),
    post: (pathname, body, options = {}) => request("POST", pathname, { ...options, body }),
    patch: (pathname, body, options = {}) => request("PATCH", pathname, { ...options, body }),
    del: (pathname, options) => request("DELETE", pathname, options),
    getCookie: (name = "xg_session") => jar.get(name) ?? null,
    setCookie: (name, value) => jar.set(name, value),
    clearCookies: () => jar.clear(),
    cookieHeader: () => [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; "),
  };
}

export function shanghaiToday() {
  return getShanghaiToday(new Date());
}

export function day(offset, base = shanghaiToday()) {
  return addDays(base, offset);
}

export function planInput(today, overrides = {}) {
  return {
    title: "晨间成长计划",
    domain: "fitness",
    why: "让每一天都有一点进步",
    startDate: addDays(today, -2),
    weeks: 2,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    tasks: [
      { title: "拉伸", minutes: 10 },
      { title: "慢跑", minutes: 20 },
    ],
    ...overrides,
  };
}

export function readStore(dataFile) {
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

export function writeStore(dataFile, data) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), "utf8");
}

export function isoAt(dateValue, hour = 8, minute = 0) {
  return isoAtUtc(dateValue, hour, minute, 0);
}

export function assertApiError(assert, response, status, code, field) {
  assert.equal(response.status, status, `expected HTTP ${status} but got ${response.status}: ${response.text}`);
  assert.ok(response.json && response.json.error, "expected an error envelope");
  assert.equal(response.json.error.code, code);
  assert.equal(typeof response.json.error.message, "string");
  assert.ok(response.json.error.message.length > 0);
  if (field) {
    assert.ok(response.json.error.fields && Object.hasOwn(response.json.error.fields, field), `expected fields.${field}: ${response.text}`);
  }
}
