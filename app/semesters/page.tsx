"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, CircleHelp } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";

const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error
  ? error.message
  : "Không kết nối được với API.";

function SemestersWorkspace() {
  const [rows, setRows] = useState<AcademicSemester[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const semesters = await apiFetch<AcademicSemester[]>("/api/v1/academic-semesters?includeInactive=true");
      setRows(sortSemestersNewestFirst(semesters));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const current = rows.find((semester) => semester.isCurrent);
  const groupedRows = useMemo(() => {
    const groups = new Map<string, AcademicSemester[]>();
    for (const semester of rows) {
      const group = groups.get(semester.academicYear) ?? [];
      group.push(semester);
      groups.set(semester.academicYear, group);
    }
    return [...groups.entries()];
  }, [rows]);
  const activeCount = rows.filter((semester) => semester.isActive).length;
  const usedCount = rows.filter((semester) => (semester._count?.templates ?? 0) > 0 || (semester._count?.examForms ?? 0) > 0).length;

  return <div className="content-wrap semester-workspace">
    <header className="page-header">
      <div>
        <div className="eyebrow"><span className="eyebrow-dot" />QUẢN LÝ HỌC KỲ</div>
        <h1>Học kỳ</h1>
        <p>Các kỳ Spring, Summer và Fall được quản lý theo năm học; kỳ hiện tại được đánh dấu tự động.</p>
      </div>
    </header>

    {error && <div className="api-error" role="alert">{error}<button type="button" className="secondary-button" onClick={() => void load()}>Thử lại</button></div>}
    {loading ? <div className="empty-state">Đang tải danh sách học kỳ…</div> : <>
      {current && <section className="semester-current-card" aria-label="Học kỳ hiện tại">
        <span className="semester-current-icon"><CalendarDays size={19} /></span>
        <div className="semester-current-copy">
          <span>HỌC KỲ HIỆN TẠI</span>
          <h2>{current.name}</h2>
          <p>{current.code} · Năm học {current.academicYear}</p>
        </div>
        <span className="semester-auto-badge"><Check size={13} />Đang áp dụng</span>
      </section>}

      <section className="subject-management-stats" aria-label="Thống kê học kỳ">
        <article><span className="subject-management-stat-icon"><CalendarDays size={16} /></span><div><small>Tổng số học kỳ</small><b>{rows.length}</b></div></article>
        <article><span className="subject-management-stat-icon"><Check size={16} /></span><div><small>Đang hoạt động</small><b>{activeCount}</b></div></article>
        <article><span className="subject-management-stat-icon"><CalendarDays size={16} /></span><div><small>Đang được sử dụng</small><b>{usedCount}</b></div></article>
      </section>

      <section className="management-panel semester-panel">
        <div className="panel-heading">
          <div><h2>Danh sách học kỳ</h2><p>Tất cả học kỳ được API trả về, sắp xếp theo năm học.</p></div>
          <span className="count-pill">{rows.length}</span>
        </div>
        {rows.length ? <div className="semester-cycle-list semester-flat-table">
              {rows.map((semester) => <div className={`semester-cycle-row${semester.isCurrent ? " is-current" : ""}`} key={semester.id}>
                <div className="semester-cycle-marker"><span /></div>
                <div className="semester-cycle-name"><b>{semester.name}</b><code>{semester.code}</code><span className="semester-year-label">{semester.academicYear}</span>{semester.isCurrent && <span className="semester-current-pill">Hiện tại</span>}</div>
                <div className="semester-cycle-usage"><span>{semester._count?.templates ?? 0} Template</span><span>{semester._count?.examForms ?? 0} Bộ đề</span></div>
                <span className={`semester-status${semester.isActive ? " is-active" : ""}`}>{semester.isActive ? "Đang hoạt động" : "Đã lưu trữ"}</span>
              </div>)}
        </div> : <div className="empty-state"><CalendarDays size={24} /><b>Chưa có học kỳ</b><span>Danh sách học kỳ sẽ xuất hiện tại đây khi API cung cấp dữ liệu.</span></div>}
      </section>

      <p className="semester-auto-note"><CircleHelp size={14} />Template và bộ đề mới mặc định sử dụng học kỳ được API đánh dấu là hiện tại{current ? <>: <b>{current.name}</b>.</> : "."}</p>
    </>}
  </div>;
}

export default function SemestersPage() {
  return <WorkspacePageFrame active="semesters" title="Học kỳ" scope="system" requireAdmin allowManager>{() => <SemestersWorkspace />}</WorkspacePageFrame>;
}
