"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, Search, UsersRound, X } from "lucide-react";
import Portal from "@/components/exam/Portal";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import type { WorkspaceAccount } from "@/components/WorkspaceSidebar";
import { ApiError, apiFetch } from "@/lib/api";

type Subject = { id: number; code: string; name: string };
type Lecturer = { id: number; email: string; fullName: string; subjectIds: number[] };
type AssignmentData = { subjects: Subject[]; lecturers: Lecturer[] };

function errorMessage(error: unknown) {
  return error instanceof ApiError || error instanceof Error ? error.message : "Không tải được danh sách phân công.";
}

function LecturerAssignmentsContent({ account }: { account: WorkspaceAccount }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [drafts, setDrafts] = useState<Record<number, number[]>>({});
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [editingLecturerId, setEditingLecturerId] = useState<number | null>(null);
  const [subjectSearch, setSubjectSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<AssignmentData>("/api/v1/lecturer-assignments");
      setSubjects(result.subjects);
      setLecturers(result.lecturers);
      setDrafts(Object.fromEntries(result.lecturers.map((lecturer) => [lecturer.id, lecturer.subjectIds])));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const visibleLecturers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return lecturers.filter((lecturer) => !query || `${lecturer.fullName} ${lecturer.email}`.toLocaleLowerCase("vi").includes(query));
  }, [lecturers, search]);
  const pageCount = Math.max(1, Math.ceil(visibleLecturers.length / pageSize));
  const pageLecturers = visibleLecturers.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstVisibleLecturer = visibleLecturers.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastVisibleLecturer = Math.min(currentPage * pageSize, visibleLecturers.length);
  const editingLecturer = lecturers.find((lecturer) => lecturer.id === editingLecturerId) ?? null;
  const visibleSubjects = useMemo(() => {
    const query = subjectSearch.trim().toLocaleLowerCase("vi");
    return subjects.filter((subject) => !query || `${subject.code} ${subject.name}`.toLocaleLowerCase("vi").includes(query));
  }, [subjects, subjectSearch]);

  useEffect(() => {
    if (!editingLecturerId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const lecturer = lecturers.find((item) => item.id === editingLecturerId);
      if (lecturer) setDrafts((current) => ({ ...current, [lecturer.id]: lecturer.subjectIds }));
      setEditingLecturerId(null);
      setSubjectSearch("");
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editingLecturerId, lecturers]);

  function toggleSubject(lecturerId: number, subjectId: number, checked: boolean) {
    setDrafts((current) => {
      const selected = current[lecturerId] ?? [];
      const next = checked ? [...new Set([...selected, subjectId])] : selected.filter((id) => id !== subjectId);
      return { ...current, [lecturerId]: next };
    });
  }

  function cancelEditing() {
    if (editingLecturer) setDrafts((current) => ({ ...current, [editingLecturer.id]: editingLecturer.subjectIds }));
    setEditingLecturerId(null);
    setSubjectSearch("");
  }

  async function save(lecturer: Lecturer) {
    const subjectIds = drafts[lecturer.id] ?? [];
    setSavingId(lecturer.id);
    setError("");
    setNotice("");
    try {
      const result = await apiFetch<{ id: number; subjectIds: number[] }>(`/api/v1/accounts/${lecturer.id}/subject-assignments`, {
        method: "PATCH",
        body: JSON.stringify({ subjectIds }),
      });
      setLecturers((current) => current.map((item) => item.id === lecturer.id ? { ...item, subjectIds: result.subjectIds } : item));
      setDrafts((current) => ({ ...current, [lecturer.id]: result.subjectIds }));
      setNotice(`Đã cập nhật môn phụ trách cho ${lecturer.fullName}.`);
      setEditingLecturerId(null);
      setSubjectSearch("");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="content-wrap lecturer-assignments-content">
      <header className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" />PHÂN CÔNG GIẢNG DẠY</div>
          <h1>Phân công giảng viên</h1>
          <p>{account.role === "ADMIN" ? "Phân công Giảng viên vào các môn học trong toàn hệ thống." : "Chỉ phân công Giảng viên vào các môn học bạn đang phụ trách."}</p>
        </div>
      </header>
      {error && <div className="api-error" role="alert">{error}<button type="button" className="secondary-button" onClick={() => void load()}>Thử lại</button></div>}
      {notice && <div className="management-notice"><Check size={15} />{notice}</div>}

      <section className="management-panel lecturer-assignments-panel">
        <div className="panel-heading">
          <div><h2>Giảng viên đang hoạt động</h2><p>{visibleLecturers.length} giảng viên · {subjects.length} môn có thể phân công</p></div>
          <label className="table-search"><Search size={15} /><input value={search} onChange={(event) => { setSearch(event.target.value); setCurrentPage(1); }} placeholder="Tìm tên hoặc email..." /></label>
        </div>
        {loading ? <div className="empty-state"><LoaderCircle className="spin" size={18} />Đang tải danh sách...</div> : visibleLecturers.length === 0 ? <div className="empty-state"><UsersRound size={22} /><b>{lecturers.length ? "Không tìm thấy giảng viên phù hợp." : "Chưa có giảng viên đang hoạt động."}</b></div> : (
          <div className="lecturer-assignment-table-wrap"><table className="lecturer-assignment-table">
            <thead><tr><th>GIẢNG VIÊN</th><th>MÔN PHỤ TRÁCH</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{pageLecturers.map((lecturer) => {
              const selected = drafts[lecturer.id] ?? [];
              const saved = [...selected].sort((a, b) => a - b).join(",") === [...lecturer.subjectIds].sort((a, b) => a - b).join(",");
              const selectedSubjects = subjects.filter((subject) => selected.includes(subject.id));
              return <tr key={lecturer.id}>
                <td><div className="lecturer-assignment-identity">
                  <span className="lecturer-assignment-avatar">{lecturer.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "GV"}</span>
                  <span><b>{lecturer.fullName}</b><small>{lecturer.email}</small></span>
                </div></td>
                <td><div className="lecturer-assignment-summary">
                  <small><b>{selected.length}</b> môn</small>
                  {selectedSubjects.length ? <div className="lecturer-assignment-preview" title={selectedSubjects.map((subject) => `${subject.code} · ${subject.name}`).join("; ")}>
                    {selectedSubjects.slice(0, 3).map((subject) => <span key={subject.id}>{subject.code}</span>)}
                    {selectedSubjects.length > 3 && <span>+{selectedSubjects.length - 3}</span>}
                  </div> : <span className="lecturer-assignment-none">Chưa được phân công môn</span>}
                </div></td>
                <td className="lecturer-assignment-action-cell"><button type="button" className="secondary-button lecturer-assignment-edit" disabled={subjects.length === 0} onClick={() => { setSubjectSearch(""); setEditingLecturerId(lecturer.id); }}>
                  {saved ? "Chọn môn" : "Chỉnh sửa · Chưa lưu"}
                </button></td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
        {!loading && visibleLecturers.length > 0 && <footer className="lecturer-assignment-pagination">
          <span>Hiển thị {firstVisibleLecturer}–{lastVisibleLecturer} / {visibleLecturers.length} giảng viên</span>
          <div className="lecturer-assignment-pagination-controls">
            <label>Số dòng
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setCurrentPage(1); }}>
                <option value={8}>8</option><option value={12}>12</option><option value={24}>24</option>
              </select>
            </label>
            <button type="button" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>‹</button>
            <span>Trang {currentPage} / {pageCount}</span>
            <button type="button" aria-label="Trang sau" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}>›</button>
          </div>
        </footer>}
      </section>

      {editingLecturer && <Portal>
        <div className="modal-backdrop lecturer-assignment-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) cancelEditing(); }}>
          <section className="question-modal lecturer-assignment-modal" role="dialog" aria-modal="true" aria-labelledby="lecturer-assignment-modal-title">
            <header className="modal-header">
              <div><span className="modal-kicker">PHÂN CÔNG MÔN HỌC</span><h2 id="lecturer-assignment-modal-title">{editingLecturer.fullName}</h2><p>{editingLecturer.email}</p></div>
              <button className="icon-button" type="button" onClick={cancelEditing} aria-label="Đóng"><X size={17} /></button>
            </header>
            <label className="table-search lecturer-assignment-search"><Search size={15} /><input autoFocus value={subjectSearch} onChange={(event) => setSubjectSearch(event.target.value)} placeholder="Tìm theo mã hoặc tên môn..." /></label>
            <div className="lecturer-assignment-modal-meta">
              <span>Đã chọn <b>{(drafts[editingLecturer.id] ?? []).length}</b> / {subjects.length} môn</span>
              <button type="button" className="lecturer-assignment-clear" disabled={(drafts[editingLecturer.id] ?? []).length === 0} onClick={() => setDrafts((current) => ({ ...current, [editingLecturer.id]: [] }))}>Bỏ chọn tất cả</button>
            </div>
            <div className="lecturer-assignment-options">
              {visibleSubjects.map((subject) => <label className="lecturer-assignment-option" key={subject.id}>
                <input type="checkbox" checked={(drafts[editingLecturer.id] ?? []).includes(subject.id)} onChange={(event) => toggleSubject(editingLecturer.id, subject.id, event.target.checked)} />
                <span><b>{subject.code}</b><small>{subject.name}</small></span>
              </label>)}
              {visibleSubjects.length === 0 && <div className="lecturer-assignment-no-results">Không tìm thấy môn học phù hợp.</div>}
            </div>
            <footer className="lecturer-assignment-modal-footer">
              <button type="button" className="secondary-button" onClick={cancelEditing}>Hủy</button>
              <button type="button" className="primary-button" disabled={savingId === editingLecturer.id || [...(drafts[editingLecturer.id] ?? [])].sort((a, b) => a - b).join(",") === [...editingLecturer.subjectIds].sort((a, b) => a - b).join(",")} onClick={() => void save(editingLecturer)}>
                {savingId === editingLecturer.id ? <LoaderCircle className="spin" size={14} /> : <Check size={14} />}
                {savingId === editingLecturer.id ? "Đang lưu..." : "Lưu phân công"}
              </button>
            </footer>
          </section>
        </div>
      </Portal>}
    </div>
  );
}

export default function LecturerAssignmentsPage() {
  return <WorkspacePageFrame active="lecturer-assignments" title="Phân công giảng viên" scope="system" requireAdmin allowManager>{(account) => <LecturerAssignmentsContent account={account} />}</WorkspacePageFrame>;
}
