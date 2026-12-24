import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createSignedLocalDownloadPath } from "../src/utils/object-storage.js";
import {
  bearerFor,
  InMemoryActivityRepository,
  InMemoryAttachmentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryObjectStorageProvider,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Attachments & Workspace Activity API", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminId = randomUUID();
  const managerId = randomUUID();
  const devAId = randomUUID();
  const devBId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let storageProvider: InMemoryObjectStorageProvider;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;
  let projectBId: string;
  let issueAId: string;
  let issueAKey: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    storageProvider = new InMemoryObjectStorageProvider();

    store.seedWorkspace(workspaceA, [
      { userId: adminId, role: "ADMIN" },
      { userId: managerId, role: "MANAGER" },
      { userId: devAId, role: "DEVELOPER" },
      { userId: devBId, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: outsiderId, role: "ADMIN" }]);

    const now = new Date();
    for (const [id, name] of [
      [adminId, "Alice Admin"],
      [managerId, "Marcus Manager"],
      [devAId, "Shreya Dev"],
      [devBId, "Rahul Dev"],
    ] as const) {
      store.users.set(id, {
        id,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}@devtrack.io`,
        name,
        avatarUrl: null,
        passwordHash: "hash",
        createdAt: now,
        updatedAt: now,
      });
    }

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      attachmentRepository: new InMemoryAttachmentRepository(store),
      activityRepository: new InMemoryActivityRepository(store),
      storageProvider,
    });

    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "API Gateway", key: "API" });
    projectAId = pA.body.data.id;

    const pSecond = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Worker Pool", key: "WRK" });
    projectBId = pSecond.body.data.id;

    const issueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({ projectId: projectAId, title: "Memory leak on worker stream" });
    issueAId = issueRes.body.data.id;
    issueAKey = issueRes.body.data.key;
  });

  it("uploads valid attachments, stores object bytes, supports signed downloads, and records activity", async () => {
    const payload = Buffer.from("ERROR 502 upstream reset at 04:21Z\n", "utf8");

    const uploaded = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAKey}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", payload, {
        filename: "../trace log.log",
        contentType: "text/plain",
      });

    expect(uploaded.status).toBe(201);
    const attachmentId = uploaded.body.data.id as string;
    expect(uploaded.body.data.fileName).toBe("trace_log.log");
    expect(uploaded.body.data.mimeType).toBe("text/plain");
    expect(uploaded.body.data.sizeBytes).toBe(payload.length);
    expect(uploaded.body.data.uploadedByName).toBe("Shreya Dev");
    // Internal storage key must never leak in public API DTO
    expect(uploaded.body.data.storageKey).toBeUndefined();
    expect(storageProvider.objects.size).toBe(1);

    // Fetch signed URL and stream bytes via signed public download route
    const signedMeta = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments/${attachmentId}/download-url`,
      )
      .set("Authorization", bearerFor(devBId));

    expect(signedMeta.status).toBe(200);
    const downloadUrl = signedMeta.body.data.downloadUrl as string;
    expect(downloadUrl).toContain(`/api/v1/attachments/signed/${attachmentId}?`);

    const downloaded = await request(app).get(downloadUrl);
    expect(downloaded.status).toBe(200);
    expect(downloaded.headers["content-disposition"]).toContain('filename="trace_log.log"');
    expect(downloaded.headers["x-content-type-options"]).toBe("nosniff");
    expect(downloaded.text).toBe(payload.toString("utf8"));

    // Reject tampered signature and expired token
    const tampered = await request(app).get(`${downloadUrl.slice(0, -4)}dead`);
    expect(tampered.status).toBe(403);

    const record = store.attachments.get(attachmentId);
    expect(record).toBeDefined();
    const expiredPath = createSignedLocalDownloadPath(attachmentId, record?.storageKey ?? "", -60);
    const expiredRes = await request(app).get(expiredPath);
    expect(expiredRes.status).toBe(403);
    expect(expiredRes.body.error.code).toBe(API_ERROR_CODES.TOKEN_EXPIRED);

    // Direct authorized stream download works for workspace members & rejects outsiders
    const authorizedStream = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments/${attachmentId}/content`,
      )
      .set("Authorization", bearerFor(devBId));
    expect(authorizedStream.status).toBe(200);

    const outsiderStream = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments/${attachmentId}/content`,
      )
      .set("Authorization", bearerFor(outsiderId));
    expect(outsiderStream.status).toBe(403);
    expect(outsiderStream.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    // Activity feed includes ATTACHMENT_UPLOADED and filters by projectId
    const workspaceFeed = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/activities?projectId=${projectAId}`)
      .set("Authorization", bearerFor(adminId));
    expect(workspaceFeed.status).toBe(200);
    expect(workspaceFeed.body.data[0].action).toBe("ATTACHMENT_UPLOADED");
    expect(workspaceFeed.body.data[0].issueKey).toBe(issueAKey);
    expect(workspaceFeed.body.data.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(["PROJECT_CREATED", "ISSUE_CREATED", "ATTACHMENT_UPLOADED"]),
    );

    const otherProjectFeed = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/activities?projectId=${projectBId}`)
      .set("Authorization", bearerFor(adminId));
    expect(otherProjectFeed.status).toBe(200);
    expect(otherProjectFeed.body.data).toHaveLength(1);
    expect(otherProjectFeed.body.data[0].action).toBe("PROJECT_CREATED");
    expect(otherProjectFeed.body.data[0].projectId).toBe(projectBId);
  });

  it("enforces file validation (extension, MIME, empty, >10MB), deletion RBAC, and archived locks", async () => {
    // Reject SVG (XSS risk)
    const svgRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", Buffer.from("<svg><script>alert(1)</script></svg>"), {
        filename: "exploit.svg",
        contentType: "image/svg+xml",
      });
    expect(svgRes.status).toBe(400);
    expect(svgRes.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    // Reject MIME/extension mismatch
    const mismatchRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", Buffer.from("MZ-binary"), {
        filename: "payload.exe",
        contentType: "image/png",
      });
    expect(mismatchRes.status).toBe(400);

    // Reject empty 0-byte upload
    const emptyRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", Buffer.alloc(0), {
        filename: "empty.txt",
        contentType: "text/plain",
      });
    expect(emptyRes.status).toBe(400);

    // Reject > 10 MB payload cleanly via Multer error handler
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 64, 0x61);
    const largeRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", oversized, {
        filename: "huge.log",
        contentType: "text/plain",
      });
    expect(largeRes.status).toBe(413);
    expect(largeRes.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    // Upload valid JSON file as devA, then verify devB cannot delete while manager CAN delete
    const validUpload = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(devAId))
      .attach("file", Buffer.from('{"ok":true}'), {
        filename: "diagnostics.json",
        contentType: "application/json",
      });
    expect(validUpload.status).toBe(201);
    const attachmentId = validUpload.body.data.id as string;

    const devBDelete = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments/${attachmentId}`)
      .set("Authorization", bearerFor(devBId));
    expect(devBDelete.status).toBe(403);
    expect(devBDelete.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    const managerDelete = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments/${attachmentId}`)
      .set("Authorization", bearerFor(managerId));
    expect(managerDelete.status).toBe(200);
    expect(managerDelete.body.data.deleted).toBe(true);
    expect(storageProvider.objects.size).toBe(0);

    // Archiving issue blocks further uploads
    await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}`)
      .set("Authorization", bearerFor(adminId));

    const blockedUpload = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/attachments`)
      .set("Authorization", bearerFor(adminId))
      .attach("file", Buffer.from("note"), {
        filename: "after-archive.txt",
        contentType: "text/plain",
      });
    expect(blockedUpload.status).toBe(400);
  });
});
