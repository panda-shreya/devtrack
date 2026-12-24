import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env.js";

export interface PutObjectParams {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface SignedUrlParams {
  attachmentId: string;
  key: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface ObjectStorageProvider {
  readonly driver: "local" | "s3" | "memory";
  putObject(params: PutObjectParams): Promise<void>;
  getObjectBuffer(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  getSignedDownloadUrl(params: SignedUrlParams): Promise<string>;
}

function buildDownloadSignature(
  attachmentId: string,
  storageKey: string,
  expiresEpochSec: number,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${attachmentId}:${storageKey}:${expiresEpochSec}`)
    .digest("hex");
}

export function createSignedLocalDownloadPath(
  attachmentId: string,
  storageKey: string,
  expiresInSeconds: number,
  secret: string = env.jwtAccessSecret,
): string {
  const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const sig = buildDownloadSignature(attachmentId, storageKey, expires, secret);
  return `/api/v1/attachments/signed/${attachmentId}?expires=${expires}&sig=${sig}`;
}

export function verifySignedAttachmentToken(input: {
  attachmentId: string;
  storageKey: string;
  expires: number;
  signature: string;
  secret?: string;
}): { valid: boolean; expired: boolean } {
  if (!Number.isFinite(input.expires) || input.expires <= 0) {
    return { valid: false, expired: false };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec > input.expires) {
    return { valid: false, expired: true };
  }

  const expectedHex = buildDownloadSignature(
    input.attachmentId,
    input.storageKey,
    input.expires,
    input.secret ?? env.jwtAccessSecret,
  );
  const actualBuf = Buffer.from(input.signature, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return { valid: false, expired: false };
  }

  return {
    valid: timingSafeEqual(actualBuf, expectedBuf),
    expired: false,
  };
}

export class LocalObjectStorageProvider implements ObjectStorageProvider {
  public readonly driver = "local" as const;
  private readonly rootDir: string;

  constructor(baseDir: string = env.ATTACHMENT_LOCAL_DIR) {
    this.rootDir = path.resolve(process.cwd(), baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = storageKey.replace(/^\/+/, "");
    const target = path.resolve(this.rootDir, normalized);
    if (!target.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new Error("Invalid object storage path");
    }
    return target;
  }

  async putObject(params: PutObjectParams): Promise<void> {
    const targetPath = this.resolveSafePath(params.key);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, params.body);
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(key);
    return readFile(targetPath);
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await rm(targetPath, { force: true });
  }

  async getSignedDownloadUrl(params: SignedUrlParams): Promise<string> {
    return createSignedLocalDownloadPath(params.attachmentId, params.key, params.expiresInSeconds);
  }
}

export class S3ObjectStorageProvider implements ObjectStorageProvider {
  public readonly driver = "s3" as const;
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: {
    endpoint?: string | undefined;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
  }) {
    this.bucket = options.bucket;
    this.client = new S3Client({
      region: options.region,
      ...(options.endpoint ? { endpoint: options.endpoint, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  async putObject(params: PutObjectParams): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    if (!response.Body) {
      throw new Error("Empty object body returned from S3 storage");
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getSignedDownloadUrl(params: SignedUrlParams): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ResponseContentDisposition: `attachment; filename="${params.fileName.replace(/"/g, "")}"`,
      ResponseContentType: params.mimeType,
    });
    return getSignedUrl(this.client, command, { expiresIn: params.expiresInSeconds });
  }
}

export function createDefaultObjectStorageProvider(): ObjectStorageProvider {
  if (
    env.ATTACHMENT_STORAGE_DRIVER === "s3" &&
    env.S3_ACCESS_KEY &&
    env.S3_SECRET_KEY &&
    env.S3_BUCKET
  ) {
    return new S3ObjectStorageProvider({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
    });
  }
  return new LocalObjectStorageProvider();
}
