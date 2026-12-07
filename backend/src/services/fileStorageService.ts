// File storage service — cloud storage adapter.
//
// The academic proposal requires Cloud Storage. This module is the single
// place where uploaded files are written, with two providers behind one
// interface:
//
//   • LocalDiskStorage (default) — writes to storage/uploads/ on the server.
//     This is LOCAL file storage, not cloud storage. It keeps the app usable
//     without any external account.
//
//   • S3CloudStorage — an S3-compatible cloud provider. It is used when the
//     CLOUD_STORAGE_* environment variables are set (endpoint, region, bucket,
//     access key, secret key). Without those credentials the cloud provider is
//     documented as "blocked" and the local provider is used instead.
//
// Switching providers never changes the API: callers use saveUpload()/fileUrl().
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "../config/appConfig.js";

export interface StoredFile {
  fileName: string;
  url: string;
  provider: "local" | "cloud-s3";
  size: number;
}

const UPLOAD_DIR = path.join(config.storageDir);

function randomName(original: string): string {
  const ext = path.extname(original).slice(0, 12);
  return `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
}

/** Is a cloud provider configured through environment variables? */
export function cloudStorageConfigured(): boolean {
  return Boolean(process.env.CLOUD_STORAGE_BUCKET && process.env.CLOUD_STORAGE_ACCESS_KEY);
}

/**
 * Saves an uploaded file through the active storage provider.
 * The returned URL is where the file can be fetched from.
 */
export async function saveUpload(file: { name: string; contentType: string; data: Buffer }): Promise<StoredFile> {
  const fileName = randomName(file.name);

  if (cloudStorageConfigured()) {
    // S3-compatible upload (requires CLOUD_STORAGE_* credentials).
    const url = await uploadToS3(fileName, file);
    return { fileName, url, provider: "cloud-s3", size: file.data.length };
  }

  // Local-disk fallback (clearly documented as local, not cloud).
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, fileName), file.data);
  return {
    fileName,
    url: `/api/files/${fileName}`,
    provider: "local",
    size: file.data.length,
  };
}

/** Reads back a locally stored upload (used by GET /api/files/:name). */
export function readLocalUpload(fileName: string): Buffer | null {
  const safe = path.basename(fileName);
  const full = path.join(UPLOAD_DIR, safe);
  if (!full.startsWith(UPLOAD_DIR) || !fs.existsSync(full)) return null;
  return fs.readFileSync(full);
}

/**
 * Minimal S3-compatible PUT using AWS Signature V4.
 * Activated only when CLOUD_STORAGE_* environment variables are present.
 */
async function uploadToS3(fileName: string, file: { contentType: string; data: Buffer }): Promise<string> {
  const bucket = process.env.CLOUD_STORAGE_BUCKET!;
  const region = process.env.CLOUD_STORAGE_REGION ?? "us-east-1";
  const endpoint = process.env.CLOUD_STORAGE_ENDPOINT ?? `https://${bucket}.s3.${region}.amazonaws.com`;
  const accessKey = process.env.CLOUD_STORAGE_ACCESS_KEY!;
  const secretKey = process.env.CLOUD_STORAGE_SECRET_KEY!;
  const host = new URL(endpoint).host;
  const key = `uploads/${fileName}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const canonicalRequest = [
    "PUT",
    `/${key}`,
    "",
    `host:${host}\nx-amz-content-sha256:UNSIGNED-PAYLOAD\nx-amz-date:${amzDate}\n`,
    "host;x-amz-content-sha256;x-amz-date",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, crypto.createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const hmac = (key2: Buffer | string, data: string) => crypto.createHmac("sha256", key2).update(data).digest();
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, dateStamp), region), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  const response = await fetch(`${endpoint}/${key}`, {
    method: "PUT",
    headers: {
      "Content-Type": file.contentType,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
    body: new Uint8Array(file.data),
  });
  if (!response.ok) throw new Error(`Cloud storage upload failed: ${response.status}`);
  return `${endpoint}/${key}`;
}

export function fileUrl(fileName: string): string {
  return `/api/files/${path.basename(fileName)}`;
}
