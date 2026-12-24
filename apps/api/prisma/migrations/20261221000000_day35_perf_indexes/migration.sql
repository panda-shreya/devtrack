-- Day 35: Composite indexes aligned with DevTrack query patterns (workspace isolation, soft-archive filtering, sorted lists, DORA window scans)

CREATE INDEX IF NOT EXISTS "projects_workspace_id_archived_at_updated_at_idx"
  ON "projects" ("workspace_id", "archived_at", "updated_at");

CREATE INDEX IF NOT EXISTS "issues_workspace_id_project_id_archived_at_status_idx"
  ON "issues" ("workspace_id", "project_id", "archived_at", "status");

CREATE INDEX IF NOT EXISTS "issues_workspace_id_archived_at_updated_at_idx"
  ON "issues" ("workspace_id", "archived_at", "updated_at" DESC);

CREATE INDEX IF NOT EXISTS "activities_workspace_id_project_id_created_at_idx"
  ON "activities" ("workspace_id", "project_id", "created_at");

CREATE INDEX IF NOT EXISTS "activities_workspace_id_issue_id_created_at_idx"
  ON "activities" ("workspace_id", "issue_id", "created_at");

CREATE INDEX IF NOT EXISTS "deployment_events_workspace_id_deployed_at_idx"
  ON "deployment_events" ("workspace_id", "deployed_at");
