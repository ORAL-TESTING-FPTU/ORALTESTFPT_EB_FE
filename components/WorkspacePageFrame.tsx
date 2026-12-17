"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "@/lib/icons";
import NotificationBell from "@/components/NotificationBell";
import GlobalFeatureSearch from "@/components/GlobalFeatureSearch";
import WorkspaceSidebar, { type WorkspaceAccount, type WorkspaceSection } from "@/components/WorkspaceSidebar";
import { ApiError, apiFetch } from "@/lib/api";
import { clearSessionAccount, getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import { clearSubjectWorkspaceCookie } from "@/lib/subject-workspace";

type Props = {
  active: WorkspaceSection;
  title: string;
  requireAdmin?: boolean;
  allowManager?: boolean;
  hideSidebar?: boolean;
  hideTopbar?: boolean;
  hideSemesterSelector?: boolean;
  scope?: "subject" | "system";
  children: (account: WorkspaceAccount) => ReactNode;
};

export default function WorkspacePageFrame({ active, title, requireAdmin = false, allowManager = false, hideSidebar = false, hideTopbar = false, hideSemesterSelector = false, scope = "subject", children }: Props) {
  const router = useRouter();
  const [account, setAccount] = useState<WorkspaceAccount | null>(() => getCachedSessionAccount());
  const [loading, setLoading] = useState(() => !getCachedSessionAccount());
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("oralbank:unauthorized", onUnauthorized);
    getSessionAccount()
      .then((current) => { if (mounted) setAccount(current); })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        else if (mounted) setError(cause instanceof Error ? cause.message : "Không tải được tài khoản.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => {
      mounted = false;
      window.removeEventListener("oralbank:unauthorized", onUnauthorized);
    };
  }, [router]);

  async function logout() {
    try { await apiFetch<void>("/api/session/logout", { method: "POST" }); }
    finally { clearSubjectWorkspaceCookie(); clearSessionAccount(); router.replace("/login"); router.refresh(); }
  }

  if (loading) return <main className="workspace-route-loading"><span className="connection-dot" />Đang xác thực phiên làm việc...</main>;
  if (error || !account) return <main className="workspace-route-loading"><div className="api-error">{error || "Không tải được tài khoản."}</div></main>;

  const forbidden = requireAdmin && account.role !== "ADMIN" && !(allowManager && account.role === "MANAGER");
  return (
    <div className="app-shell">
      {!hideSidebar && <WorkspaceSidebar account={account} active={active} scope={scope} onLogout={() => void logout()} />}
      <main className="main-area">
        {!hideTopbar && <header className="topbar">
          <div className="breadcrumbs"><span>{scope === "system" ? "Quản trị hệ thống" : "Workspace"}</span><ChevronRight size={14} /><b>{title}</b></div>
          <div className="topbar-actions"><GlobalFeatureSearch role={account.role} hideSemesterSelector={hideSemesterSelector} /><NotificationBell role={account.role} email={account.email} /><div className="top-avatar" title={account.fullName}>{account.fullName.split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase() || "U"}</div></div>
        </header>}
        {forbidden ? <div className="content-wrap"><section className="admin-restricted"><b>Khu vực dành cho quản trị viên</b><span>Tài khoản hiện tại không có quyền truy cập trang {title.toLowerCase()}.</span></section></div> : children(account)}
      </main>
    </div>
  );
}
