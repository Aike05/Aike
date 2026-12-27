import fs from "node:fs";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { writeStoreAtomic } from "./store.mjs";

const STORE_KEY = "store.json";
const BACKUP_PREFIX = "backups/store-";

/** Railway Buckets expose S3-compatible credentials. We read explicit AIKE_S3_* variables set on the service. */
export function s3ConfigFromEnv(env = process.env) {
  const bucket = env.AIKE_S3_BUCKET;
  const endpoint = env.AIKE_S3_ENDPOINT;
  const accessKeyId = env.AIKE_S3_ACCESS_KEY_ID;
  const secretAccessKey = env.AIKE_S3_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return null;
  return { bucket, endpoint, region: env.AIKE_S3_REGION || "auto", accessKeyId, secretAccessKey, urlStyle: env.AIKE_S3_URL_STYLE || "virtual-host" };
}

export function isS3StoreConfigured(env = process.env) {
  return s3ConfigFromEnv(env) !== null;
}

function makeClient(config) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.urlStyle === "path",
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Avoid SDK checksum headers that some S3-compatible providers reject.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

function isMissing(error) {
  return error?.name === "NoSuchKey" || error?.name === "NotFound" || error?.$metadata?.httpStatusCode === 404;
}

/** Pull the authoritative store from the bucket into the container's local cache before the app starts. */
export async function hydrateStoreFromS3(dataFile, { logger = console } = {}) {
  const config = s3ConfigFromEnv();
  if (!config) return { status: "disabled" };
  const client = makeClient(config);
  try {
    const response = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: STORE_KEY }));
    const text = await response.Body.transformToString();
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.users)) throw new Error("remote store JSON is not an Aike snapshot");
    writeStoreAtomic(path.resolve(dataFile), parsed);
    logger.log(`[Aike] 已从 Railway Bucket 恢复数据（${text.length} 字节）`);
    return { status: "restored", bytes: text.length };
  } catch (error) {
    if (isMissing(error)) { logger.log("[Aike] Railway Bucket 暂无历史数据，将创建新的 store.json"); return { status: "empty" }; }
    logger.error("[Aike] 从 Bucket 恢复数据失败：", error?.message ?? error);
    throw error;
  }
}

/**
 * Serialize local transactions into ordered S3 PUTs. The local JSON file keeps its atomic-write/read behavior;
 * this writer is the remote durability layer used only when AIKE_S3_* variables are configured.
 */
export function createS3Writer({ logger = console } = {}) {
  const config = s3ConfigFromEnv();
  if (!config) return null;
  const client = makeClient(config);
  let chain = Promise.resolve();
  let failures = 0;
  function schedule(text) {
    chain = chain.then(async () => {
      await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: STORE_KEY, Body: text, ContentType: "application/json" }));
    }).catch((error) => {
      failures += 1;
      logger.error("[Aike] 写入 Railway Bucket 失败：", error?.name ?? "", error?.message ?? error);
    });
    return chain;
  }
  async function flush(timeoutMs = 8000) {
    await Promise.race([chain, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
    return { failures };
  }
  async function snapshot(text, { keep = 14, now = new Date() } = {}) {
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const key = `${BACKUP_PREFIX}${stamp}.json`;
    await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: text, ContentType: "application/json" }));
    try {
      const listed = await client.send(new ListObjectsV2Command({ Bucket: config.bucket, Prefix: BACKUP_PREFIX }));
      const keys = (listed.Contents || []).map((item) => item.Key).filter(Boolean).sort();
      const max = Math.max(1, Number.isFinite(Number(keep)) ? Math.floor(Number(keep)) : 14);
      for (const oldKey of keys.slice(0, Math.max(0, keys.length - max))) {
        await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: oldKey }));
      }
    } catch (error) {
      logger.error("[Aike] 清理旧 Bucket 备份失败（新备份已写入）：", error?.message ?? error);
    }
    return key;
  }
  return { schedule, flush, snapshot, failures: () => failures };
}

/** Optional helper for tests/diagnostics: write arbitrary text into a bucket key using the same client config. */
export async function putBucketText(key, body, contentType = "application/json") {
  const config = s3ConfigFromEnv();
  if (!config) throw new Error("AIKE_S3_* is not configured");
  const client = makeClient(config);
  await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }));
}
