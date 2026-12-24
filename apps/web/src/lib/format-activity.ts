export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function describeActivityAction(
  action: string,
  metadata: Record<string, unknown> | null,
  fallbackKey?: string | null,
): string {
  const key =
    metadata && typeof metadata.key === "string" ? metadata.key : (fallbackKey ?? "issue");

  switch (action) {
    case "ISSUE_CREATED":
      return `created ${key}`;
    case "ISSUE_STATUS_CHANGED": {
      const fromStatus =
        metadata && typeof metadata.fromStatus === "string" ? metadata.fromStatus : "previous";
      const toStatus =
        metadata && typeof metadata.toStatus === "string" ? metadata.toStatus : "new";
      return `moved ${key} from ${fromStatus} to ${toStatus}`;
    }
    case "ISSUE_UPDATED": {
      if (
        metadata &&
        typeof metadata.fromPriority === "string" &&
        typeof metadata.toPriority === "string"
      ) {
        return `changed priority on ${key} from ${metadata.fromPriority} to ${metadata.toPriority}`;
      }
      return `updated ${key}`;
    }
    case "ISSUE_ARCHIVED":
      return `archived ${key}`;
    case "ISSUE_RESTORED":
      return `restored ${key}`;
    case "COMMENT_ADDED":
      return `commented on ${key}`;
    case "COMMENT_EDITED":
      return `edited a comment on ${key}`;
    case "COMMENT_DELETED":
      return `deleted a comment on ${key}`;
    case "ATTACHMENT_UPLOADED": {
      const fileName =
        metadata && typeof metadata.fileName === "string" ? metadata.fileName : "a file";
      return `attached ${fileName} to ${key}`;
    }
    case "ATTACHMENT_DELETED": {
      const fileName =
        metadata && typeof metadata.fileName === "string" ? metadata.fileName : "a file";
      return `removed ${fileName} from ${key}`;
    }
    default:
      return action.toLowerCase().replace(/_/g, " ");
  }
}
