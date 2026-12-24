import {
  DeploymentSource,
  DeploymentStatus,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  WorkspaceRole,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SEED_PASSWORD_COST = 12;

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash("DevTrack123!", SEED_PASSWORD_COST);

  // 1. Seed Users
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@devtrack.dev" },
    update: { name: "Shrey Dev" },
    create: {
      email: "admin@devtrack.dev",
      name: "Shrey Dev",
      passwordHash,
    },
  });

  const managerUser = await prisma.user.upsert({
    where: { email: "manager@devtrack.dev" },
    update: { name: "Ananya Rao" },
    create: {
      email: "manager@devtrack.dev",
      name: "Ananya Rao",
      passwordHash,
    },
  });

  const devUser = await prisma.user.upsert({
    where: { email: "dev@devtrack.dev" },
    update: { name: "Rahul Verma" },
    create: {
      email: "dev@devtrack.dev",
      name: "Rahul Verma",
      passwordHash,
    },
  });

  // 2. Seed Workspace & Memberships
  const workspace = await prisma.workspace.upsert({
    where: { slug: "devtrack-core" },
    update: { name: "DevTrack Core" },
    create: {
      name: "DevTrack Core",
      slug: "devtrack-core",
    },
  });

  const adminMember = await prisma.workspaceMember.upsert({
    where: {
      workspaceId_userId: { workspaceId: workspace.id, userId: adminUser.id },
    },
    update: { role: WorkspaceRole.ADMIN },
    create: {
      workspaceId: workspace.id,
      userId: adminUser.id,
      role: WorkspaceRole.ADMIN,
    },
  });

  const managerMember = await prisma.workspaceMember.upsert({
    where: {
      workspaceId_userId: { workspaceId: workspace.id, userId: managerUser.id },
    },
    update: { role: WorkspaceRole.MANAGER },
    create: {
      workspaceId: workspace.id,
      userId: managerUser.id,
      role: WorkspaceRole.MANAGER,
    },
  });

  const devMember = await prisma.workspaceMember.upsert({
    where: {
      workspaceId_userId: { workspaceId: workspace.id, userId: devUser.id },
    },
    update: { role: WorkspaceRole.DEVELOPER },
    create: {
      workspaceId: workspace.id,
      userId: devUser.id,
      role: WorkspaceRole.DEVELOPER,
    },
  });

  // 3. Seed Projects & Project Members (composite workspace-isolated FKs)
  const devProject = await prisma.project.upsert({
    where: { workspaceId_key: { workspaceId: workspace.id, key: "DEV" } },
    update: { name: "Platform Core", issueSequence: 5 },
    create: {
      workspaceId: workspace.id,
      key: "DEV",
      name: "Platform Core",
      description: "Core developer collaboration workspace, Kanban engine, and API gateway.",
      status: ProjectStatus.ACTIVE,
      issueSequence: 5,
      leadId: adminUser.id,
      deadline: new Date("2026-12-22T00:00:00.000Z"),
    },
  });

  const apiProject = await prisma.project.upsert({
    where: { workspaceId_key: { workspaceId: workspace.id, key: "API" } },
    update: { name: "Auth & RBAC Gateway" },
    create: {
      workspaceId: workspace.id,
      key: "API",
      name: "Auth & RBAC Gateway",
      description: "JWT access tokens, refresh token family rotation, and workspace RBAC.",
      status: ProjectStatus.ACTIVE,
      issueSequence: 0,
      leadId: managerUser.id,
      deadline: new Date("2026-12-16T00:00:00.000Z"),
    },
  });

  await prisma.projectMember.createMany({
    data: [
      {
        projectId: devProject.id,
        workspaceId: workspace.id,
        workspaceMemberId: adminMember.id,
        projectRole: ProjectRole.MANAGER,
      },
      {
        projectId: devProject.id,
        workspaceId: workspace.id,
        workspaceMemberId: managerMember.id,
        projectRole: ProjectRole.MANAGER,
      },
      {
        projectId: devProject.id,
        workspaceId: workspace.id,
        workspaceMemberId: devMember.id,
        projectRole: ProjectRole.MEMBER,
      },
      {
        projectId: apiProject.id,
        workspaceId: workspace.id,
        workspaceMemberId: managerMember.id,
        projectRole: ProjectRole.MANAGER,
      },
    ],
    skipDuplicates: true,
  });

  // 4. Seed Issue Labels
  const labelDefinitions = [
    { name: "security", color: "#e56b6f" },
    { name: "backend", color: "#60a5fa" },
    { name: "frontend", color: "#34d399" },
    { name: "database", color: "#e5a93c" },
  ] as const;

  const labelMap = new Map<string, string>();
  for (const labelDef of labelDefinitions) {
    const label = await prisma.issueLabel.upsert({
      where: { workspaceId_name: { workspaceId: workspace.id, name: labelDef.name } },
      update: { color: labelDef.color },
      create: {
        workspaceId: workspace.id,
        name: labelDef.name,
        color: labelDef.color,
      },
    });
    labelMap.set(label.name, label.id);
  }

  // 5. Seed Issues across all 5 statuses
  const seedIssues = [
    {
      number: 1,
      key: "DEV-1",
      title: "Design composite workspace FK constraints on ProjectMember",
      description:
        "Use composite unique constraints so cross-workspace assignments are rejected at the DB level.",
      type: IssueType.TASK,
      status: IssueStatus.BACKLOG,
      priority: IssuePriority.MEDIUM,
      severity: IssueSeverity.HIGH,
      aiCategory: "Database",
      position: 1000,
      reporterId: adminUser.id,
      assigneeId: adminUser.id,
      dueDate: new Date("2026-12-18T00:00:00.000Z"),
      labelName: "database",
    },
    {
      number: 2,
      key: "DEV-2",
      title: "Implement optimistic rollback for Kanban column drag",
      description:
        "Restore previous column position and show error feedback if move endpoint fails.",
      type: IssueType.IMPROVEMENT,
      status: IssueStatus.TODO,
      priority: IssuePriority.HIGH,
      severity: IssueSeverity.MEDIUM,
      aiCategory: "Frontend",
      position: 1000,
      reporterId: managerUser.id,
      assigneeId: devUser.id,
      dueDate: new Date("2026-12-12T00:00:00.000Z"),
      labelName: "frontend",
    },
    {
      number: 3,
      key: "DEV-3",
      title: "Enforce refresh-token family revocation on concurrent replay",
      description:
        "Hash refresh tokens with SHA-256 and revoke token families on replay outside grace window.",
      type: IssueType.BUG,
      status: IssueStatus.IN_PROGRESS,
      priority: IssuePriority.URGENT,
      severity: IssueSeverity.CRITICAL,
      aiCategory: "Security",
      position: 1000,
      reporterId: adminUser.id,
      assigneeId: managerUser.id,
      dueDate: new Date("2026-12-07T00:00:00.000Z"),
      labelName: "security",
    },
    {
      number: 4,
      key: "DEV-4",
      title: "Authorize Socket.IO workspace room joins via membership lookup",
      description:
        "Validate JWT handshake and verify WorkspaceMember membership before joining rooms.",
      type: IssueType.FEATURE,
      status: IssueStatus.IN_REVIEW,
      priority: IssuePriority.HIGH,
      severity: IssueSeverity.HIGH,
      aiCategory: "Security",
      position: 1000,
      reporterId: managerUser.id,
      assigneeId: adminUser.id,
      dueDate: new Date("2026-12-08T00:00:00.000Z"),
      labelName: "backend",
    },
    {
      number: 5,
      key: "DEV-5",
      title: "Ship editorial monochrome design system and dashboard",
      description:
        "Standardize deep charcoal surfaces, 1px hairline borders, and dark/light theme parity.",
      type: IssueType.IMPROVEMENT,
      status: IssueStatus.DONE,
      priority: IssuePriority.LOW,
      severity: IssueSeverity.LOW,
      aiCategory: "UI/UX",
      position: 1000,
      reporterId: adminUser.id,
      assigneeId: devUser.id,
      dueDate: new Date("2026-12-08T00:00:00.000Z"),
      labelName: "frontend",
    },
  ] as const;

  let securityIssueId: string | undefined;

  for (const item of seedIssues) {
    const issue = await prisma.issue.upsert({
      where: {
        projectId_number: { projectId: devProject.id, number: item.number },
      },
      update: { title: item.title, status: item.status },
      create: {
        workspaceId: workspace.id,
        projectId: devProject.id,
        number: item.number,
        key: item.key,
        title: item.title,
        description: item.description,
        type: item.type,
        status: item.status,
        priority: item.priority,
        severity: item.severity,
        aiCategory: item.aiCategory,
        position: item.position,
        reporterId: item.reporterId,
        assigneeId: item.assigneeId,
        dueDate: item.dueDate,
      },
    });

    if (item.key === "DEV-3") {
      securityIssueId = issue.id;
    }

    const labelId = labelMap.get(item.labelName);
    if (labelId) {
      await prisma.issueLabelOnIssue.createMany({
        data: [{ issueId: issue.id, labelId, workspaceId: workspace.id }],
        skipDuplicates: true,
      });
    }
  }

  // 6. Seed Comment, Activity & Notification (idempotent check via existing count)
  if (securityIssueId) {
    const existingComments = await prisma.comment.count({ where: { issueId: securityIssueId } });
    if (existingComments === 0) {
      await prisma.comment.create({
        data: {
          workspaceId: workspace.id,
          issueId: securityIssueId,
          authorId: managerUser.id,
          body: "Verified SHA-256 refresh token hashing and token family invalidation on replay.",
        },
      });
    }

    const existingActivities = await prisma.activity.count({
      where: { issueId: securityIssueId },
    });
    if (existingActivities === 0) {
      await prisma.activity.create({
        data: {
          workspaceId: workspace.id,
          projectId: devProject.id,
          issueId: securityIssueId,
          actorId: adminUser.id,
          action: "ISSUE_CREATED",
          metadata: { key: "DEV-3", priority: "URGENT" },
        },
      });
    }
  }

  const existingNotifications = await prisma.notification.count({
    where: { workspaceId: workspace.id, userId: managerUser.id },
  });
  if (existingNotifications === 0) {
    await prisma.notification.create({
      data: {
        workspaceId: workspace.id,
        userId: managerUser.id,
        type: "ISSUE_ASSIGNED",
        title: "Assigned to DEV-3",
        body: "Shrey Dev assigned DEV-3 (Enforce refresh-token family revocation) to you.",
        linkUrl: "/issues/DEV-3",
      },
    });
  }

  // 7. Seed DORA DeploymentEvents (real deployment + recovery timestamps)
  const existingDeployments = await prisma.deploymentEvent.count({
    where: { workspaceId: workspace.id, projectId: devProject.id },
  });

  if (existingDeployments === 0) {
    await prisma.deploymentEvent.createMany({
      data: [
        {
          workspaceId: workspace.id,
          projectId: devProject.id,
          triggeredById: adminUser.id,
          environment: "production",
          commitSha: "a1b2c3d4e5f67890",
          versionTag: "v0.1.0",
          status: DeploymentStatus.SUCCESS,
          commitTimestamp: new Date("2026-12-06T09:00:00.000Z"),
          deployedAt: new Date("2026-12-06T10:30:00.000Z"),
          source: DeploymentSource.MANUAL,
        },
        {
          workspaceId: workspace.id,
          projectId: devProject.id,
          triggeredById: managerUser.id,
          environment: "production",
          commitSha: "b2c3d4e5f6789012",
          versionTag: "v0.1.1",
          status: DeploymentStatus.FAILED,
          commitTimestamp: new Date("2026-12-07T14:00:00.000Z"),
          deployedAt: new Date("2026-12-07T15:00:00.000Z"),
          recoveredAt: new Date("2026-12-07T15:42:00.000Z"),
          source: DeploymentSource.GITHUB_ACTIONS,
        },
        {
          workspaceId: workspace.id,
          projectId: devProject.id,
          triggeredById: adminUser.id,
          environment: "production",
          commitSha: "c3d4e5f678901234",
          versionTag: "v0.1.2",
          status: DeploymentStatus.SUCCESS,
          commitTimestamp: new Date("2026-12-08T11:15:00.000Z"),
          deployedAt: new Date("2026-12-08T12:00:00.000Z"),
          source: DeploymentSource.GITHUB_ACTIONS,
        },
      ],
    });
  }

  console.log("DevTrack database seed completed successfully.");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
