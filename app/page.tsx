"use client";

import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DashboardOverview from "@/components/DashboardOverview";

export default function OverviewPage() {
  return (
    <WorkspacePageFrame active="overview" title="Tổng quan">
      {(account) => <DashboardOverview fullName={account.fullName} />}
    </WorkspacePageFrame>
  );
}
