import { IssueDetailView } from "@/features/issues/components/issue-detail-view";

export default async function IssueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IssueDetailView issueKey={decodeURIComponent(id)} />;
}
