"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity, ArrowUpRight, BookOpenCheck, Boxes, CircleHelp, Menu, Library, LayoutTemplate,
  ClipboardList, FileQuestion, LayoutDashboard, LogOut, Settings2, UsersRound, X,
} from "lucide-react";

export type WorkspaceAccount = { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" };
export type WorkspaceSection = "overview" | "questions" | "exams" | "subjects" | "templates" | "topics" | "users" | "activity" | "settings";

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMenu = () => setMobileOpen(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeMenu(); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", closeOnEscape); };
  }, [mobileOpen]);

  const initials = account?.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "U";
  const isAdmin = account?.role === "ADMIN";
  const roleName = account?.role === "ADMIN" ? "Quản trị viên" : "Quản lý";

  return (
    <>
      <button className="mobile-nav-toggle icon-button" type="button" aria-label="Open navigation" aria-controls="workspace-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={19} /></button>
      {mobileOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={closeMenu} />}
      <aside id="workspace-navigation" className={mobileOpen ? "sidebar sidebar-open" : "sidebar"} onClick={(event) => { if ((event.target as HTMLElement).closest("a")) closeMenu(); }}>
      <div className="brand">
        <div className="brand-mark"><BookOpenCheck size={20} strokeWidth={2.2} /></div>
        <Image className="brand-logo" src="/fpt-education-university.webp" alt="FPT Education · FPT University" width={240} height={96} priority /><button className="sidebar-mobile-close icon-button" type="button" onClick={closeMenu} aria-label="Close menu"><X size={19} /></button>
      </div>
      <div className="workspace-switcher" role="group" aria-label="Không gian hiện tại"><div className="workspace-avatar">O</div><span><b>OralBank</b><small>Không gian học thuật</small></span></div>
      <nav className="sidebar-nav" aria-label="Điều hướng chính">
        <p className="nav-label">KHÔNG GIAN LÀM VIỆC</p>
        <Link className={`nav-item ${active === "overview" ? "active" : ""}`} href="/"><LayoutDashboard size={17} /><span>Tổng quan</span></Link>
        <Link className={`nav-item ${active === "questions" ? "active" : ""}`} href="/questions"><FileQuestion size={17} /><span>Kho câu hỏi</span>{typeof questionCount === "number" && <span className="nav-count">{questionCount}</span>}</Link>
        <Link className={`nav-item ${active === "exams" ? "active" : ""}`} href="/exam-forms"><ClipboardList size={17} /><span>Bộ đề thi</span></Link>
        <Link className={`nav-item ${active === "subjects" ? "active" : ""}`} href="/subjects"><Library size={17} /><span>Môn học</span></Link>
        <Link className={`nav-item ${active === "templates" ? "active" : ""}`} href="/templates"><LayoutTemplate size={17} /><span>Template đề thi</span></Link>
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
    </>
  );
}
