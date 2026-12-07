"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Activity, ArrowUpRight, BookOpenCheck, Boxes, ChevronDown, CircleHelp,
  ClipboardList, FileQuestion, LayoutDashboard, LogOut, Settings2, UsersRound,
} from "lucide-react";

export type WorkspaceAccount = { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" };
export type WorkspaceSection = "overview" | "questions" | "exams" | "topics" | "users" | "activity" | "settings";

export default function WorkspaceSidebar({
  account,
  active,
  questionCount,
  onLogout,
}: {
  account: WorkspaceAccount | null;
  active: WorkspaceSection;
  questionCount?: number;
  onLogout: () => void;
}) {
  const initials = account?.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "U";
  const isAdmin = account?.role === "ADMIN";
  const roleName = account?.role === "ADMIN" ? "Quản trị viên" : "Quản lý";

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><BookOpenCheck size={20} strokeWidth={2.2} /></div>
        <Image className="brand-logo" src="/fpt-education-university.webp" alt="FPT Education · FPT University" width={240} height={96} priority />
      </div>
      <div className="workspace-switcher"><div className="workspace-avatar">P</div><span><b>PEN401 Oral</b><small>Không gian học thuật</small></span><ChevronDown size={15} /></div>
      <nav className="sidebar-nav" aria-label="Điều hướng chính">
        <p className="nav-label">KHÔNG GIAN LÀM VIỆC</p>
        <Link className={`nav-item ${active === "overview" ? "active" : ""}`} href="/"><LayoutDashboard size={17} /><span>Tổng quan</span></Link>
        <Link className={`nav-item ${active === "questions" ? "active" : ""}`} href="/questions"><FileQuestion size={17} /><span>Kho câu hỏi</span>{typeof questionCount === "number" && <span className="nav-count">{questionCount}</span>}</Link>
        <Link className={`nav-item ${active === "exams" ? "active" : ""}`} href="/exam-forms"><ClipboardList size={17} /><span>Bộ đề thi</span></Link>
        <Link className={`nav-item ${active === "topics" ? "active" : ""}`} href="/topics"><Boxes size={17} /><span>Chủ đề & Unit</span></Link>
        <p className="nav-label nav-spaced">QUẢN TRỊ</p>
        <Link className={`nav-item ${active === "users" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/users" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "ADMIN only" : undefined}><UsersRound size={17} /><span>Người dùng</span></Link>
        <Link className={`nav-item ${active === "activity" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/activity" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "ADMIN only" : undefined}><Activity size={17} /><span>Hoạt động</span></Link>
        <Link className={`nav-item ${active === "settings" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/settings" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "ADMIN only" : undefined}><Settings2 size={17} /><span>Cài đặt</span></Link>
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><CircleHelp size={16} /></div><b>Cần hỗ trợ?</b><p>Xem hướng dẫn quản lý kho đề.</p><button type="button">Xem hướng dẫn <ArrowUpRight size={13} /></button></div>
        <div className="profile"><div className="profile-avatar">{initials}</div><span><b>{account?.fullName ?? "Tài khoản"}</b><small>{account?.email} · {roleName}</small></span><button className="profile-logout" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={16} /></button></div>
      </div>
    </aside>
  );
}
