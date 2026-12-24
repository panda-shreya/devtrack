import type { PaginationMeta } from "../../utils/api-response.js";
import { buildPaginationMeta } from "../../utils/prisma-helpers.js";
import type { ActivityRepository, WorkspaceActivityRecord } from "./repository.js";
import type { ListWorkspaceActivitiesQuery } from "./validator.js";

export class ActivityService {
  constructor(private readonly activityRepository: ActivityRepository) {}

  async listWorkspaceActivities(
    workspaceId: string,
    query: ListWorkspaceActivitiesQuery,
  ): Promise<{ activities: WorkspaceActivityRecord[]; pagination: PaginationMeta }> {
    const { activities, total } = await this.activityRepository.listByWorkspace(workspaceId, query);
    return {
      activities,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}
