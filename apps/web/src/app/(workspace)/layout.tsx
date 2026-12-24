import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { IssuesPrototypeProvider } from "@/features/issues/issues-store";

export default function WorkspaceLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <IssuesPrototypeProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </IssuesPrototypeProvider>
  );
}
