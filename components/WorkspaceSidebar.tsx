"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity, BookOpen, BookOpenCheck, Boxes, Menu, LayoutTemplate, ChevronDown, Check, CalendarDays,
  ClipboardCheck, ClipboardList, FileQuestion, History, KeyRound, LayoutDashboard, LogOut, Settings2, UsersRound, UserRoundPlus, X, Music2, Images, FolderOpen,
  SlidersHorizontal,
} from "lucide-react";
import { NavigationIcon } from "@/components/icons/icon-system";
import { useSubjectWorkspace } from "@/lib/subject-workspace";

export type WorkspaceAccount = { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" | "LECTURER" };
export type WorkspaceSection = "overview" | "questions" | "exams" | "templates" | "question-formats" | "question-tags" | "question-configurations" | "rubrics" | "topics" | "audio" | "images" | "users" | "activity" | "settings" | "clients" | "usage" | "subjects" | "semesters" | "lecturer-assignments";

export default function WorkspaceSidebar({
  account,
  active,
  questionCount,
  scope = "subject",
  onLogout,
}: {
  account: WorkspaceAccount | null;
  active: WorkspaceSection;
  questionCount?: number;
  scope?: "subject" | "system";
  onLogout: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [subjectMenuOpen, setSubjectMenuOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(active === "audio" || active === "images");
  const subjectMenuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { subjects, current, loading, switchSubject } = useSubjectWorkspace();
  const closeMenu = () => setMobileOpen(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeMenu(); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", closeOnEscape); };
  }, [mobileOpen]);

  useEffect(() => {
    if (!subjectMenuOpen) return;
    const closeOutside = (event: MouseEvent) => { if (!subjectMenuRef.current?.contains(event.target as Node)) setSubjectMenuOpen(false); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setSubjectMenuOpen(false); };
    document.addEventListener("mousedown", closeOutside);
    window.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("mousedown", closeOutside); window.removeEventListener("keydown", closeEscape); };
  }, [subjectMenuOpen]);

  function chooseSubject(id: number) {
    if (!switchSubject(id)) return;
    setSubjectMenuOpen(false);
    closeMenu();
    router.replace("/overview");
    router.refresh();
  }

  const initials = account?.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "U";
  const isAdmin = account?.role === "ADMIN";
  const canManageSubjects = isAdmin || account?.role === "MANAGER";
  const canManageQuestionCatalog = isAdmin || account?.role === "MANAGER";
  const roleName = account?.role === "ADMIN" ? "Quản trị viên" : account?.role === "MANAGER" ? "Quản lý" : "Giảng viên";

  return (
    <>
      <button className="mobile-nav-toggle icon-button" type="button" aria-label="Open navigation" aria-controls="workspace-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={19} /></button>
      {mobileOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={closeMenu} />}
      <aside id="workspace-navigation" className={mobileOpen ? "sidebar sidebar-open" : "sidebar"} onClick={(event) => { if ((event.target as HTMLElement).closest("a")) closeMenu(); }}>
      <div className="brand">
        <div className="brand-mark"><BookOpenCheck size={20} strokeWidth={2.2} /></div>
        <Link className="brand-logo-link" href="/" aria-label="Về trang chọn môn học"><Image className="brand-logo" src="/fpt-education-university.webp" alt="FPT Education · FPT University" width={240} height={96} priority /></Link><button className="sidebar-mobile-close icon-button" type="button" onClick={closeMenu} aria-label="Close menu"><X size={19} /></button>
      </div>
      {scope === "subject" && <div className="subject-workspace-switcher" ref={subjectMenuRef}>
        <span className="subject-switcher-label">KHÔNG GIAN MÔN HỌC</span>
        <button type="button" className="subject-switcher-trigger" aria-haspopup="listbox" aria-expanded={subjectMenuOpen} onClick={() => setSubjectMenuOpen((open) => !open)}>
          <span className="subject-switcher-copy"><b>{loading ? "Đang tải..." : current?.code ?? "Chưa chọn môn"}</b><small>{current?.name ?? "Chọn không gian"}</small></span><ChevronDown size={15} />
        </button>
        {subjectMenuOpen && <div className="subject-switcher-menu" role="listbox" aria-label="Chọn không gian môn học">
          {subjects.map((subject) => <button type="button" role="option" aria-selected={subject.id === current?.id} key={subject.id} onClick={() => chooseSubject(subject.id)}><span><b>{subject.code}</b><small>{subject.name}</small></span>{subject.id === current?.id && <Check size={15}/>}</button>)}
          <div className="subject-switcher-links"><Link href="/" onClick={() => setSubjectMenuOpen(false)}>Xem tất cả môn học</Link></div>
        </div>}
      </div>}
      <nav className="sidebar-nav" aria-label="Điều hướng chính">
        {scope === "subject" ? <>
        <p className="nav-label">KHÔNG GIAN LÀM VIỆC</p>
        <Link className={`nav-item ${active === "overview" ? "active" : ""}`} href="/overview"><LayoutDashboard size={17} /><span>Tổng quan</span></Link>
        <Link className={`nav-item ${active === "templates" ? "active" : ""}`} href="/templates"><LayoutTemplate size={17} /><span>Template đề thi</span></Link>
        <Link className={`nav-item ${active === "questions" ? "active" : ""}`} href="/questions"><FileQuestion size={17} /><span>Kho câu hỏi</span>{typeof questionCount === "number" && <span className="nav-count">{questionCount}</span>}</Link>
        <Link className={`nav-item ${active === "exams" ? "active" : ""}`} href="/exam-forms"><ClipboardList size={17} /><span>Bộ đề thi</span></Link>
        <Link className={`nav-item ${active === "topics" ? "active" : ""}`} href="/topics"><Boxes size={17} /><span>CLO & Unit</span></Link>
        <button className={`nav-item nav-group-trigger ${active === "audio" || active === "images" ? "active" : ""}`} type="button" aria-expanded={resourcesOpen} aria-controls="resources-subnav" onClick={() => setResourcesOpen((open) => !open)}><FolderOpen size={17} /><span>Tài nguyên</span><ChevronDown className="nav-group-chevron" size={15} /></button>
        {resourcesOpen && <div className="nav-subitems" id="resources-subnav">
          <Link className={`nav-item nav-subitem ${active === "audio" ? "active" : ""}`} href="/audio-library"><NavigationIcon icon={Music2} active={active === "audio"} size="md" /><span>Thư viện audio</span></Link>
          <Link className={`nav-item nav-subitem ${active === "images" ? "active" : ""}`} href="/image-library"><NavigationIcon icon={Images} active={active === "images"} size="md" /><span>Thư viện hình ảnh</span></Link>
        </div>}
        </> : <>
        <p className="nav-label">QUẢN LÝ ĐÀO TẠO</p>
        <Link className={`nav-item ${active === "overview" ? "active" : ""}`} href="/"><BookOpen size={17} /><span>Môn học</span></Link>
        {canManageSubjects && <>
        <Link className={`nav-item ${active === "subjects" ? "active" : ""}`} href="/subject-management"><Settings2 size={17} /><span>Quản lý môn học</span></Link>
        <Link className={`nav-item ${active === "semesters" ? "active" : ""}`} href="/semesters"><CalendarDays size={17} /><span>Học kỳ</span></Link>
        <Link className={`nav-item ${active === "lecturer-assignments" ? "active" : ""}`} href="/lecturer-assignments"><UserRoundPlus size={17} /><span>Phân công giảng viên</span></Link>
        </>}
        {canManageQuestionCatalog && <>
        <p className="nav-label nav-spaced">QUẢN LÝ CÂU HỎI</p>
        <Link className={`nav-item ${active === "question-formats" ? "active" : ""}`} href="/question-formats"><FileQuestion size={17} /><span>Loại câu hỏi</span></Link>
        <Link className={`nav-item ${active === "question-configurations" ? "active" : ""}`} href="/question-configurations"><SlidersHorizontal size={17} /><span>Dạng câu hỏi</span></Link>
        <Link className={`nav-item ${active === "rubrics" ? "active" : ""}`} href="/rubrics"><ClipboardCheck size={17} /><span>Rubric chấm bài</span></Link>
        </>}
        {isAdmin && <>
        <p className="nav-label nav-system-section">QUẢN TRỊ HỆ THỐNG</p>
        <Link className={`nav-item ${active === "users" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/users" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "Chỉ quản trị viên" : undefined}><UsersRound size={17} /><span>Người dùng</span></Link>
        <Link className={`nav-item ${active === "activity" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/activity" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "Chỉ quản trị viên" : undefined}><Activity size={17} /><span>Hoạt động</span></Link>
        <Link className={`nav-item ${active === "clients" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/clients" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "Chỉ quản trị viên" : undefined}><KeyRound size={17} /><span>Client tích hợp</span></Link>
        <Link className={`nav-item ${active === "usage" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/usage" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "Chỉ quản trị viên" : undefined}><History size={17} /><span>Lịch sử cấp đề</span></Link>
        <Link className={`nav-item ${active === "settings" ? "active" : ""} ${isAdmin ? "" : "nav-item-disabled"}`} href={isAdmin ? "/settings" : "#"} aria-disabled={!isAdmin} onClick={(event) => { if (!isAdmin) event.preventDefault(); }} title={!isAdmin ? "Chỉ quản trị viên" : undefined}><Settings2 size={17} /><span>Cài đặt</span></Link>
        </>}
        </>}
      </nav>
      <div className="sidebar-bottom">
        <div className="profile"><div className="profile-avatar">{initials}</div><span><b>{account?.fullName ?? "Tài khoản"}</b><small>{account?.email} · {roleName}</small></span><button className="profile-logout" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={16} /></button></div>
      </div>
      </aside>
    </>
  );
}
