"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Activity, ArrowUpRight, BookOpenCheck, Boxes, ChevronDown, CircleHelp,
  ClipboardList, FileQuestion, LayoutDashboard, LogOut, Settings2, UsersRound,
} from "lucide-react";

export type WorkspaceAccount = { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" };
export type WorkspaceSection = "questions" | "exams" | "topics";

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
        <Link className="nav-item" href="/"><LayoutDashboard size={17} /><span>Tổng quan</span></Link>
        <Link className={`nav-item ${active === "questions" ? "active" : ""}`} href="/"><FileQuestion size={17} /><span>Kho câu hỏi</span>{typeof questionCount === "number" && <span className="nav-count">{questionCount}</span>}</Link>
        <Link className={`nav-item ${active === "exams" ? "active" : ""}`} href="/exam-forms"><ClipboardList size={17} /><span>Bộ đề thi</span></Link>
        <button className={`nav-item ${active === "topics" ? "active" : ""} nav-item-disabled`} type="button" disabled title="Đang chờ API Topic riêng"><Boxes size={17} /><span>Chủ đề & Unit</span></button>
        <p className="nav-label nav-spaced">QUẢN TRỊ</p>
        <button className="nav-item nav-item-disabled" type="button" disabled><UsersRound size={17} /><span>Người dùng</span></button>
        <button className="nav-item nav-item-disabled" type="button" disabled><Activity size={17} /><span>Hoạt động</span></button>
        <button className="nav-item nav-item-disabled" type="button" disabled><Settings2 size={17} /><span>Cài đặt</span></button>
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><CircleHelp size={16} /></div><b>Cần hỗ trợ?</b><p>Xem hướng dẫn quản lý kho đề.</p><button type="button">Xem hướng dẫn <ArrowUpRight size={13} /></button></div>
        <div className="profile"><div className="profile-avatar">{initials}</div><span><b>{account?.fullName ?? "Tài khoản"}</b><small>{account?.email} · {roleName}</small></span><button className="profile-logout" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={16} /></button></div>
      </div>
    </aside>
  );
}
