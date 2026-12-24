"use client";
import Portal from "@/components/exam/Portal";
import ExamNoticeToast from "@/components/exam/ExamNoticeToast";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  BookOpenCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Copy, Eye, FileText, LoaderCircle,
  Layers3, Plus, Search, Send, Settings2, Target, Trash2, Upload, X,
} from "lucide-react";
import WorkspaceSidebar, { type WorkspaceAccount } from "@/components/WorkspaceSidebar";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import DropdownSelect from "@/components/DropdownSelect";
import NotificationBell from "@/components/NotificationBell";
import GlobalFeatureSearch from "@/components/GlobalFeatureSearch";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject } from "@/lib/subjects";
import type { ExamTemplate } from "@/lib/templates";
import { weightToPoints } from "@/lib/exam-builder";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";
import { useGlobalSemesterSelection } from "@/lib/global-semester";
import { clearSubjectWorkspaceCookie } from "@/lib/subject-workspace";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import modalStyles from "./exam-form-modal.module.css";
import { clearSessionAccount, getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import ExamExportMenu from "@/components/exam/ExamExportMenu";
import ExamStatusBadge from "@/components/exam/ExamStatusBadge";
import { runLifecycleAction, type ExamStatus } from "@/lib/exam-lifecycle";

type ExamForm = {
  id: number;
  sourceId: string;
  courseCode: string;
  formNo: string;
  title: string;
  totalMinutes: number;
  testingMinutes: number;
  totalPoints: number | string;
  _count?: { parts: number; rules: number };
  templateId?: number | null;
  semesterId?: number | null;
  semester?: { id: number; code: string; name: string; academicYear: string } | null;
  template?: { id: number; code: string; name: string; semester?: { name: string; academicYear: string } | null } | null;
  status?: ExamStatus;
  approvedRevisionNo?: number | null;
};

type FormStatusFilter = ExamStatus | "ALL";
const STATUS_FILTERS: { value: FormStatusFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "DRAFT", label: "Nháp" },
  { value: "SUBMITTED", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "REJECTED", label: "Bị từ chối" },
  { value: "INACTIVE", label: "Ngừng sử dụng" },
];
const EMPTY_STATUS_COUNTS: Record<ExamStatus, number> = { DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 0, INACTIVE: 0 };
const secondsLabel = (seconds: number) => `${Math.max(0, Math.round(seconds)).toLocaleString("vi-VN")} giây`;

type ExamRule = { id: number; orderNo: number; ruleText: string };
type ExamFormDetail = ExamForm & {
  rules: ExamRule[];
  parts: Array<{
    id: number;
    partNo: number;
    title: string;
    skill: string;
    timeLimitSec: number;
    weightPct: number | string;
    rawPoints: number | string;
    units: Array<{ unit: { unitNo: number; unitName: string } }>;
    sections: Array<{ id: number; code: string; title: string; items: Array<{ id: number }> }>;
  }>;
};

type ExamFormList = { data: ExamForm[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
type FormNoAvailability = "idle" | "checking" | "available" | "duplicate" | "error";

function compactSourceId(sourceId: string) {
  return sourceId.length > 18 ? `${sourceId.slice(0, 8)}…${sourceId.slice(-6)}` : sourceId;
}

function readableLegacyFormCode(form: ExamForm) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(form.sourceId)) return null;
  const courseCode = form.courseCode.trim().toUpperCase();
  const semesterCode = form.semester?.code.trim().toUpperCase();
  const formNumber = /^Form (0[1-9]|[1-9][0-9])$/.exec(form.formNo.trim())?.[1];
  if (!formNumber || !/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(courseCode)) return null;
  if ((form.semesterId != null || form.semester) && !semesterCode) return null;
  if (semesterCode && !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(semesterCode)) return null;
  return `${courseCode}${semesterCode ? `-${semesterCode}` : ""}-F${formNumber}`;
}

function ExamFormSourceId({ form, onCopy }: { form: ExamForm; onCopy: (form: ExamForm) => void }) {
  const readableCode = readableLegacyFormCode(form);
  return <>
    {readableCode && <div className="exam-source-id">
      <span className="exam-source-id-label">Mã chuẩn</span>
      <code>{readableCode}</code>
    </div>}
    <div className="exam-source-id">
      <span className="exam-source-id-label">{readableCode ? "Source ID API" : "Source ID"}</span>
      <code title={form.sourceId}>{readableCode ? compactSourceId(form.sourceId) : form.sourceId}</code>
      <button type="button" aria-label={`Sao chép Source ID ${form.formNo}`} title="Sao chép Source ID" onClick={() => onCopy(form)}><Copy size={12} /></button>
    </div>
  </>;
}

function formNumberFromCode(formNo: string) {
  return /^Form ([0-9]{2})$/.exec(formNo)?.[1] ?? "";
}

function copyTextFallback(value: string) {
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.setAttribute("aria-hidden", "true");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  field.focus();
  field.select();
  field.setSelectionRange(0, field.value.length);
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Clipboard copy was not allowed");
}

function messageFor(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API.";
}

const examSkillLabels: Record<string, string> = {
  VOCAB_GRAMMAR: "Từ vựng & ngữ pháp",
  READ_LISTEN: "Đọc & nghe",
  WRITE: "Viết",
  SPEAK: "Nói",
};

export default function ExamFormsPage() {
  const router = useRouter();
  const workspace = useSubjectWorkspace();
  const workspaceSubjectId = workspace.current?.id;
  const workspaceSubjectCode = workspace.current?.code;
  const workspaceReady = !workspace.loading && workspace.current !== null;
  const [account, setAccount] = useState<WorkspaceAccount | null>(() => getCachedSessionAccount());
  const [forms, setForms] = useState<ExamForm[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [templates, setTemplates] = useState<ExamTemplate[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [globalSemesterId] = useGlobalSemesterSelection();
  const currentSemester = semesters.find((semester) => semester.isCurrent) ?? semesters[0] ?? null;
  const semesterFilter = globalSemesterId === "ALL"
    ? "ALL"
    : globalSemesterId && semesters.some((semester) => String(semester.id) === globalSemesterId)
      ? globalSemesterId
      : String(currentSemester?.id ?? "ALL");
  const selectedSemesterId = semesterFilter === "ALL" ? String(currentSemester?.id ?? "") : semesterFilter;
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [selectedCourseCode, setSelectedCourseCode] = useState("");
  const [page, setPage] = useState(1);
  const [totalForms, setTotalForms] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<FormStatusFilter | null>(null);
  const [statusCounts, setStatusCounts] = useState(EMPTY_STATUS_COUNTS);
  const [transitioningFormId, setTransitioningFormId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dismissNotice = useCallback(() => setNotice(""), []);
  const [editing, setEditing] = useState<ExamForm | "new" | null>(null);
  const [formNumberInput, setFormNumberInput] = useState("");
  const [formNoAvailability, setFormNoAvailability] = useState<FormNoAvailability>("idle");
  const [formNoAvailabilityMessage, setFormNoAvailabilityMessage] = useState("");
  const [detail, setDetail] = useState<ExamFormDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDeleteForm, setConfirmDeleteForm] = useState<ExamForm | null>(null);
  const [deletingFormId, setDeletingFormId] = useState<number | null>(null);

  useEffect(() => {
    if (!editing) return;
    const courseCode = editing === "new" ? selectedCourseCode : editing.courseCode;
    const number = Number(formNumberInput);
    if (!courseCode || !Number.isInteger(number) || number < 1 || number > 99) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const formNo = "Form " + String(number).padStart(2, "0");
      const params = new URLSearchParams({ courseCode, formNo });
      params.set("semesterId", editing === "new" ? selectedSemesterId || "null" : editing.semesterId ? String(editing.semesterId) : "null");
      if (editing !== "new") params.set("excludeId", String(editing.id));
      try {
        const result = await apiFetch<{ available: boolean }>("/api/v1/exam-forms/check-form-no?" + params);
        if (cancelled) return;
        setFormNoAvailability(result.available ? "available" : "duplicate");
        setFormNoAvailabilityMessage(result.available ? "Mã bộ đề đang còn trống." : "Mã này đã được dùng trong môn học.");
      } catch {
        if (cancelled) return;
        setFormNoAvailability("error");
        setFormNoAvailabilityMessage("Không kiểm tra được mã bộ đề. Vui lòng thử lại.");
      }
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [editing, formNumberInput, selectedCourseCode, selectedSemesterId]);

  const loadForms = useCallback(async (targetPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const current = await getSessionAccount();
      setAccount(current);
      const [firstPage, subjectList, templateRows, semesterRows] = await Promise.all([
        apiFetch<ExamFormList>("/api/v1/exam-forms?page=1&limit=20"),
        apiFetch<Subject[]>("/api/v1/subjects"),
        apiFetch<ExamTemplate[]>(`/api/v1/templates?subjectId=${workspaceSubjectId}`),
        apiFetch<AcademicSemester[]>("/api/v1/academic-semesters"),
      ]);
      const remainingPages = await Promise.all(
        Array.from({ length: Math.max(firstPage.pagination.totalPages - 1, 0) }, (_, index) =>
          apiFetch<ExamFormList>(`/api/v1/exam-forms?page=${index + 2}&limit=20`),
        ),
      );
      const allForms = [firstPage, ...remainingPages].flatMap((result) => result.data);
      const orderedSemesters = sortSemestersNewestFirst(semesterRows);
      const selectedFilter = semesterFilter === "ALL" || orderedSemesters.some((semester) => String(semester.id) === semesterFilter)
        ? semesterFilter
        : String(orderedSemesters.find((semester) => semester.isCurrent)?.id ?? orderedSemesters[0]?.id ?? "ALL");
      const scopedForms = allForms.filter((form) => form.courseCode === workspaceSubjectCode && (selectedFilter === "ALL" || String(form.semesterId ?? "") === selectedFilter));
      const counts = { ...EMPTY_STATUS_COUNTS };
      for (const form of scopedForms) counts[form.status ?? "DRAFT"] += 1;
      setStatusCounts(counts);
      const selectedStatus = statusFilter ?? (current.role === "MANAGER" || current.role === "ADMIN" ? "SUBMITTED" : "ALL");
      const visibleForms = selectedStatus === "ALL" ? scopedForms : scopedForms.filter((form) => (form.status ?? "DRAFT") === selectedStatus);
      const scopedPageCount = Math.max(Math.ceil(visibleForms.length / 20), 1);
      const selectedPage = Math.min(targetPage, scopedPageCount);
      const pageForms = visibleForms.slice((selectedPage - 1) * 20, selectedPage * 20);
      setSubjects(subjectList);
      setTemplates(templateRows.filter((template) => template.subjectId === workspaceSubjectId));
      setSemesters(orderedSemesters);
      setForms(pageForms);
      setPage(selectedPage);
      setTotalForms(visibleForms.length);
      setTotalPages(scopedPageCount);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setError(messageFor(cause));
    } finally {
      setLoading(false);
    }
  }, [router, workspaceSubjectId, workspaceSubjectCode, semesterFilter, statusFilter]);

  useEffect(() => {
    if (!workspaceReady) return;
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("oralbank:unauthorized", onUnauthorized);
    const timer = window.setTimeout(() => { void loadForms(1); }, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("oralbank:unauthorized", onUnauthorized);
    };
  }, [loadForms, router, workspaceReady]);

  const filteredForms = useMemo(() => forms.filter((form) =>
    `${form.formNo} ${form.title}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [forms, query]);
  const totalParts = forms.reduce((sum, form) => sum + (form._count?.parts ?? 0), 0);
  const totalRules = forms.reduce((sum, form) => sum + (form._count?.rules ?? 0), 0);
  const canReview = account?.role === "MANAGER" || account?.role === "ADMIN";
  const visibleStatusFilters = canReview
    ? STATUS_FILTERS.filter(({ value }) => value === "SUBMITTED" || value === "APPROVED" || value === "REJECTED" || value === "ALL")
    : STATUS_FILTERS.filter(({ value }) => value !== "INACTIVE");
  const activeStatusFilter = statusFilter ?? (canReview ? "SUBMITTED" : "ALL");

  async function sendForReview(form: ExamForm) {
    setTransitioningFormId(form.id);
    setError("");
    setNotice("");
    try {
      await runLifecycleAction(form.id, "submit");
      setNotice(`${form.formNo} đã được gửi cho quản lý duyệt.`);
      await loadForms(page);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setTransitioningFormId(null);
    }
  }
  async function copySourceId(form: ExamForm) {
    setError("");
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(form.sourceId);
        } catch {
          copyTextFallback(form.sourceId);
        }
      } else {
        copyTextFallback(form.sourceId);
      }
      setNotice(`Source ID của ${form.formNo} đã được sao chép.`);
    } catch {
      setError("Không thể sao chép Source ID. Vui lòng thử lại.");
    }
  }

  async function openDetail(form: ExamForm) {
    setDetailLoading(true);
    setDetail(null);
    try {
      setDetail(await apiFetch<ExamFormDetail>(`/api/v1/exam-forms/${form.id}`));
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (editing === "new" && !semesters.some((semester) => String(semester.id) === selectedSemesterId)) {
      setError("Vui lòng chọn học kỳ cho Bộ đề mới.");
      return;
    }
    const body = {
      formNo: `Form ${String(Number(formData.get("formNoNumber"))).padStart(2, "0")}`,
      title: String(formData.get("title")).trim(),
      totalPoints: Number(formData.get("totalPoints")),
      ...(editing === "new"
        ? {
            courseCode: selectedCourseCode,
            templateId: Number(selectedTemplateId),
            semesterId: Number(selectedSemesterId),
          }
        : {}),
    };
    setSaving(true);
    setError("");
    try {
      const courseCode = editing === "new" ? selectedCourseCode : editing?.courseCode;
      if (courseCode) {
        const params = new URLSearchParams({ courseCode, formNo: body.formNo });
        params.set("semesterId", editing === "new" ? selectedSemesterId || "null" : editing?.semesterId ? String(editing.semesterId) : "null");
        if (editing !== "new" && editing) params.set("excludeId", String(editing.id));
        const availability = await apiFetch<{ available: boolean }>("/api/v1/exam-forms/check-form-no?" + params);
        if (!availability.available) {
          setFormNoAvailability("duplicate");
          setFormNoAvailabilityMessage("Mã này đã được dùng trong môn học.");
          setError("Không thể lưu vì mã bộ đề đã tồn tại trong môn học.");
          return;
        }
      }
      if (editing === "new") {
        const created = await apiFetch<ExamForm>("/api/v1/exam-forms", { method: "POST", body: JSON.stringify(body) });
        setEditing(null);
        router.push(`/exam-forms/${created.id}/configure`);
        return;
      } else if (editing) {
        await apiFetch<ExamForm>("/api/v1/exam-forms/" + editing.id, { method: "PATCH", body: JSON.stringify(body) });
        setNotice("Đã cập nhật bộ đề thi.");
      }
      setEditing(null);
      await loadForms(page);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setSaving(false);
    }
  }

  async function deleteForm(form: ExamForm) {
    setDeletingFormId(form.id);
    setError("");
    try {
      await apiFetch<void>("/api/v1/exam-forms/" + form.id, { method: "DELETE" });
      setConfirmDeleteForm(null);
      setNotice("Đã xóa bộ đề thi.");
      const nextPage = Math.min(page, Math.max(totalPages - (forms.length === 1 ? 1 : 0), 1));
      await loadForms(nextPage);
    } catch (cause) {
      setConfirmDeleteForm(null);
      setError(messageFor(cause));
    } finally {
      setDeletingFormId(null);
    }
  }

  async function logout() {
    try { await apiFetch<void>("/api/session/logout", { method: "POST" }); }
    finally { clearSubjectWorkspaceCookie(); clearSessionAccount(); router.replace("/login"); router.refresh(); }
  }

  if (!workspaceReady) {
    return <main className="workspace-route-loading">Đang tải không gian môn học...</main>;
  }

  return (
    <div className="app-shell">
      <WorkspaceSidebar account={account} active="exams" onLogout={() => void logout()} />
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><b>Bộ đề thi</b></div>
          <div className="topbar-actions"><GlobalFeatureSearch role={account?.role ?? "LECTURER"} /><NotificationBell role={account?.role ?? ""} email={account?.email ?? ""} /><div className="top-avatar" title={account?.fullName}>{account?.fullName.split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase() || "U"}</div></div>
        </header>
        <div className="content-wrap">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-dot" />QUẢN LÝ BỘ ĐỀ</div><h1>Bộ đề thi</h1><p>Tạo bộ đề từ template và quản lý thông tin, câu hỏi cùng quy định thi.</p></div>
            <div className="heading-actions"><Link className="secondary-button" href="/exam-forms/import"><Upload size={16} />Nhập JSON</Link><button className="primary-button" onClick={() => { setSelectedCourseCode(workspace.current?.code ?? ""); setSelectedTemplateId(""); setFormNumberInput(""); setFormNoAvailability("idle"); setFormNoAvailabilityMessage(""); setEditing("new"); }} disabled={!workspace.current}><Plus size={17} />Tạo bộ đề</button></div>
          </div>
          {error && <div className="api-error" role="alert">{error}</div>}
          <ExamNoticeToast message={notice} onDismiss={dismissNotice} />

          <section className="stats-grid exam-stats" aria-label="Thống kê bộ đề">
            <article className="stat-card"><div className="stat-top"><span>{canReview && activeStatusFilter === "SUBMITTED" ? "Bộ đề chờ duyệt" : "Bộ đề trong danh sách"}</span><span className="stat-icon violet"><FileText size={17} /></span></div><div className="stat-value">{totalForms}<span className="stat-unit">đề</span></div><div className="stat-foot">Theo học kỳ và trạng thái đang lọc</div></article>
            <article className="stat-card"><div className="stat-top"><span>Phần thi · trang này</span><span className="stat-icon blue"><Layers3 size={17} /></span></div><div className="stat-value">{totalParts}<span className="stat-unit">phần</span></div><div className="stat-foot">Cấu trúc của các đề đang hiển thị</div></article>
            <article className="stat-card"><div className="stat-top"><span>Quy định · trang này</span><span className="stat-icon mint"><BookOpenCheck size={17} /></span></div><div className="stat-value">{totalRules}<span className="stat-unit">mục</span></div><div className="stat-foot">Quy định trong danh sách hiện tại</div></article>
            <article className="stat-card"><div className="stat-top"><span>Template có sẵn</span><span className="stat-icon amber"><Clock3 size={17} /></span></div><div className="stat-value">{templates.filter((template) => template.isActive).length}<span className="stat-unit">template</span></div><div className="stat-foot">Trong không gian hiện tại</div></article>
          </section>

          <section className="question-panel exam-panel">
            <div className="panel-heading"><div><div className="panel-title-line"><h2>{canReview ? "Bộ đề cần quản lý" : "Bộ đề của tôi"}</h2><span className="count-pill">{loading ? "…" : filteredForms.length}</span></div><p>{canReview ? "Xem bộ đề đã gửi trong các môn được phân công; duyệt để cấp phiên bản cho hệ thống thi." : "Theo dõi bộ đề theo học kỳ và gửi bản nháp cho quản lý duyệt khi đã hoàn tất."}</p></div><div className="exam-form-list-tools"><label className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã đề hoặc tiêu đề..." /></label></div></div>
            <div className="section-tabs exam-review-tabs" aria-label="Lọc trạng thái bộ đề">
              {visibleStatusFilters.map(({ value, label }) => {
                const count = loading ? "…" : value === "ALL" ? Object.values(statusCounts).reduce((sum, total) => sum + total, 0) : statusCounts[value];
                return <button key={value} type="button" aria-pressed={activeStatusFilter === value} className={activeStatusFilter === value ? "tab-active" : ""} onClick={() => { setStatusFilter(value); setPage(1); }}>{label}<span className="exam-review-count">{count}</span></button>;
              })}
            </div>
            <div className="table-scroll" aria-busy={loading}><table className="mobile-card-table exam-table"><thead><tr><th>MÃ BỘ ĐỀ</th><th>TÊN BỘ ĐỀ</th><th>TEMPLATE</th><th>HỌC KỲ</th><th>THỜI LƯỢNG</th><th>ĐIỂM</th><th>TRẠNG THÁI</th><th>CẤU TRÚC</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>
              {filteredForms.map((form) => <tr key={form.id}><td data-label="Mã bộ đề"><span className="exam-code">{form.formNo}</span><ExamFormSourceId form={form} onCopy={(row) => void copySourceId(row)} /></td><td data-label="Tên bộ đề"><button className="exam-title-link" onClick={() => router.push(`/exam-forms/${form.id}/configure`)} title="Cấu hình câu hỏi trong bộ đề">{form.title}</button></td><td data-label="Template">{form.template?<span className="exam-code">{form.template.code} · {form.template.name}</span>:<span className="management-muted">Không dùng</span>}</td><td data-label="Học kỳ"><span>{form.semester ? `${form.semester.name} (${form.semester.code})` : "Chưa gắn học kỳ"}</span></td><td data-label="Thời lượng"><div className="exam-cell-stack"><span>{secondsLabel(form.totalMinutes * 60)}</span><small>{secondsLabel(form.testingMinutes * 60)} làm bài</small></div></td><td data-label="Điểm"><div className="exam-cell-stack"><b>{Number(form.totalPoints).toLocaleString("vi-VN")}</b><small>điểm</small></div></td><td data-label="Trạng thái"><ExamStatusBadge status={form.status ?? "DRAFT"} approvedRevisionNo={form.approvedRevisionNo} /></td><td data-label="Cấu trúc"><div className="exam-structure-summary"><span className="exam-structure">{form._count?.parts ?? 0} phần</span><small>{form._count?.rules ?? 0} quy định</small></div></td><td data-label="Thao tác"><div className="row-actions exam-actions">{account?.role === "LECTURER" && (form.status ?? "DRAFT") === "DRAFT" && <button type="button" className="exam-review-action" disabled={transitioningFormId === form.id} onClick={() => void sendForReview(form)} title="Gửi bộ đề cho quản lý duyệt">{transitioningFormId === form.id ? <Clock3 size={14} className="exam-review-spinner" /> : <Send size={14} />}{transitioningFormId === form.id ? "Đang gửi" : "Gửi quản lý"}</button>}{canReview && (form.status ?? "DRAFT") === "SUBMITTED" && <button type="button" className="exam-review-action is-review" onClick={() => router.push(`/exam-forms/${form.id}/configure`)} title="Mở bộ đề để duyệt hoặc từ chối"><CheckCircle2 size={14} />Xem xét</button>}{account && <ExamExportMenu compact examFormId={form.id} formNo={form.formNo} role={account.role} approvedRevisionNo={form.approvedRevisionNo} />}<button aria-label={`Báo cáo CLO ${form.formNo}`} title="Báo cáo độ phủ CLO" onClick={() => router.push(`/exam-forms/${form.id}/coverage`)}><Target size={15} /></button><button aria-label={`Cấu hình ${form.formNo}`} title="Cấu hình template đề" onClick={() => router.push(`/exam-forms/${form.id}/configure`)}><Settings2 size={15} /></button><button aria-label={`Xem ${form.formNo}`} title="Xem cấu trúc" onClick={() => void openDetail(form)}><Eye size={15} /></button><button aria-label={`Sửa ${form.formNo}`} title="Sửa thông tin" onClick={() => { setSelectedCourseCode(form.courseCode); setFormNumberInput(formNumberFromCode(form.formNo)); setFormNoAvailability("checking"); setFormNoAvailabilityMessage("Đang kiểm tra mã bộ đề..."); setEditing(form); }}><FileText size={15} /></button><button aria-label={`Xóa ${form.formNo}`} title="Xóa bộ đề" onClick={() => setConfirmDeleteForm(form)}><Trash2 size={15} /></button></div></td></tr>)}
              {!loading && filteredForms.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <div className="empty-state">
                      <FileText size={20} />
                      <b>
                        {error
                          ? "Không tải được danh sách bộ đề"
                          : forms.length === 0
                            ? canReview && activeStatusFilter === "SUBMITTED" ? "Chưa có bộ đề chờ duyệt" : "Chưa có bộ đề thi"
                            : "Không tìm thấy bộ đề phù hợp"}
                      </b>
                      <span>
                        {error
                          ? "Kiểm tra BE, phiên đăng nhập và API_PROXY_TARGET."
                          : forms.length === 0
                            ? canReview && activeStatusFilter === "SUBMITTED" ? "Bộ đề giảng viên gửi trong học kỳ này sẽ hiển thị tại đây." : canReview ? "Chưa có bộ đề ở trạng thái này trong học kỳ đã chọn." : "Tạo bộ đề đầu tiên từ một template đang hoạt động."
                            : "Thử từ khóa tìm kiếm khác."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody></table>
              {loading && <div className="exam-table-loading" role="status"><LoaderCircle size={18} className="exam-table-loading-spinner" />Đang tải danh sách bộ đề...</div>}
            </div>
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-3 py-2 sm:px-5">
              <span className="text-xs text-muted-foreground" aria-live="polite">
                Trang <b>{page}</b> · Hiển thị <b>{loading ? "…" : filteredForms.length}</b> trong <b>{loading ? "…" : totalForms}</b> bộ đề
              </span>
              <Pagination aria-label="Phân trang bộ đề thi" className="mr-0 ml-auto w-auto">
                <PaginationContent className="gap-1">
                  <PaginationItem>
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Trang trước" disabled={page <= 1 || loading} onClick={() => void loadForms(page - 1)}>
                      <ChevronLeft aria-hidden="true" />
                    </Button>
                  </PaginationItem>
                  <PaginationItem>
                    <span aria-current="page" className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-accent px-1.5 text-xs font-semibold text-accent-foreground tabular-nums">
                      {page}
                    </span>
                  </PaginationItem>
                  <PaginationItem>
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Trang tiếp theo" disabled={page >= totalPages || loading} onClick={() => void loadForms(page + 1)}>
                      <ChevronRight aria-hidden="true" />
                    </Button>
                  </PaginationItem>
                  <PaginationItem>
                    <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void loadForms()}>
                      Tải lại
                    </Button>
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </section>
        </div>
      </main>

      {editing && (
        <Portal><div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setEditing(null);
            }
          }}
        >
          <form className="question-modal exam-form-modal" onSubmit={saveForm}>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">
                  {editing === "new"
                    ? "TẠO BỘ ĐỀ"
                    : `${editing.formNo}`}
                </span>
                <h2>
                  {editing === "new" ? "Tạo bộ đề thi" : "Chỉnh sửa bộ đề"}
                </h2>
                <p>
                  {editing === "new"
                    ? "Điền thông tin đề; sau khi tạo sẽ mở trực tiếp màn hình thêm câu hỏi."
                    : "Môn học và template được khóa sau khi tạo bộ đề."}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setEditing(null)}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <div className="form-grid">
              <label>
                Môn học
                {editing === "new" ? (
                  <input value={`${workspace.current?.code ?? ""} · ${workspace.current?.name ?? ""}`} readOnly />
                ) : (
                  <input disabled value={`${editing.courseCode} · ${subjects.find((subject) => subject.code === editing.courseCode)?.name ?? ""}`} />
                )}
              </label>
              <label>
                Mã bộ đề
                <div className="exam-form-number-control"><span>Form</span><input name="formNoNumber" type="number" min="1" max="99" step="1" required value={formNumberInput} onChange={(event) => { const value = event.currentTarget.value; setFormNumberInput(value); const validNumber = Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 99; setFormNoAvailability(validNumber ? "checking" : "idle"); setFormNoAvailabilityMessage(validNumber ? "Đang kiểm tra mã bộ đề..." : ""); }} placeholder="02" aria-label="Số thứ tự bộ đề" /></div>
                <small className="form-field-hint" aria-live="polite">{formNoAvailabilityMessage || "Chọn số từ 01 đến 99. Mã được lưu theo dạng Form 02."}</small>
              </label>
              {editing === "new" ? (
                <input type="hidden" name="semesterId" value={selectedSemesterId} />
              ) : (
                <label className="form-full">
                  Học kỳ của Bộ đề
                  <input disabled value={editing.semester ? `${editing.semester.name} · ${editing.semester.academicYear}` : "Chưa gắn học kỳ"} />
                </label>
              )}
              {editing === "new" && (() => {
                const subject = subjects.find((row) => row.code === selectedCourseCode);
                const activeTemplates = templates.filter((row) => row.isActive && row.subjectId === subject?.id && (row.semesterId == null || semesterFilter === "ALL" || String(row.semesterId) === semesterFilter));
                return (
                  <div className="form-full">
                    <label>
                      Template
                      <DropdownSelect
                        value={selectedTemplateId}
                        options={activeTemplates.map((row) => ({
                          value: String(row.id),
                          label: `${row.code} · ${row.name} · ${row.semester ? `${row.semester.name} ${row.semester.academicYear}${row.semester.isActive ? "" : " (học kỳ đã tắt)"}` : "Dùng chung"}`,
                        }))}
                        onChange={setSelectedTemplateId}
                        ariaLabel="Template của bộ đề"
                        className="dropdown-field"
                        disabled={activeTemplates.length === 0}
                        placeholder="Chọn template"
                      />
                    </label>
                    {activeTemplates.length === 0 && subject && (
                      <p className="management-muted">
                        Môn học chưa có template đang hoạt động. {" "}
                        <Link href={`/templates?subjectId=${subject.id}`}>
                          Tạo hoặc kích hoạt template
                        </Link>
                        .
                      </p>
                    )}
                    {(() => {
                      const selectedTemplate = activeTemplates.find((row) => String(row.id) === selectedTemplateId);
                      return selectedTemplate ? <div className={`${modalStyles.templateSummary} form-full`} aria-live="polite"><span><b>{secondsLabel(selectedTemplate.totalMinutes * 60)}</b>Tổng thời lượng</span><span><b>{secondsLabel(selectedTemplate.testingMinutes * 60)}</b>Thời gian làm bài</span></div> : null;
                    })()}
                  </div>
                );
              })()}
              {editing !== "new" && (
                <label className="form-full">
                  Template
                  <input disabled value={editing.template ? `${editing.template.code} · ${editing.template.name}` : "Không dùng template"} />
                </label>
              )}
              <label className="form-full">
                Tên bộ đề
                <input
                  name="title"
                  required
                  defaultValue={editing === "new" ? "" : editing.title}
                  placeholder="Tên bộ đề thi"
                />
              </label>
              <label>
                Điểm tối đa
                <input
                  name="totalPoints"
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  defaultValue={editing === "new" ? 10 : Number(editing.totalPoints)}
                />
              </label>
            </div>
              <div className="modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setEditing(null)}
                disabled={saving}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={
                  saving ||
                  formNoAvailability !== "available" ||
                  (editing === "new" &&
                    (!selectedCourseCode || !selectedTemplateId))
                }
              >
                <Plus size={16} />
                {saving
                  ? "Đang lưu..."
                  : editing === "new"
                    ? "Tạo và thêm câu hỏi"
                    : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div></Portal>
      )}

      {confirmDeleteForm && <ConfirmDeleteDialog title="Xóa bộ đề thi?" subject={`${confirmDeleteForm.formNo}`} detail={confirmDeleteForm.title} description="Bạn sắp xóa bộ đề sau." warning="Toàn bộ cấu trúc, phần thi, section, câu hỏi đã xếp và quy định thuộc bộ đề cũng sẽ bị xóa. Thao tác này không thể hoàn tác." confirmLabel="Xóa bộ đề" busy={deletingFormId !== null} onCancel={() => setConfirmDeleteForm(null)} onConfirm={() => void deleteForm(confirmDeleteForm)} />}

      {(detail || detailLoading) && <Portal><div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}><section className={`question-modal ${modalStyles.examDetailModal}`}>
        <div className="modal-header"><div><span className="modal-kicker">Chi tiết bộ đề</span><h2>{detail ? `${detail.formNo}` : "Đang tải cấu trúc..."}</h2><p>{detail?.title}</p></div><button type="button" className="icon-button" onClick={() => setDetail(null)} aria-label="Đóng"><X size={18} /></button></div>
        {detail && <div className={modalStyles.detailBody}>
          <div className={modalStyles.detailSummary}>
            <span><b>{secondsLabel(detail.totalMinutes * 60)}</b><small>Tổng thời lượng</small></span>
            <span><b>{secondsLabel(detail.testingMinutes * 60)}</b><small>Thời gian làm bài</small></span>
            <span><b>{Number(detail.totalPoints).toLocaleString("vi-VN")}</b><small>Điểm tối đa</small></span>
          </div>
          <div className={modalStyles.detailSection}>
            <div className={modalStyles.sectionTitle}><h3>Cấu trúc các phần</h3><span>{detail.parts.length} Part</span></div>
            {detail.parts.length ? <div className={modalStyles.partList}>{[...detail.parts].sort((a, b) => a.partNo - b.partNo).map((part) => <article className={modalStyles.detailPart} key={part.id}>
              <div className={modalStyles.detailPartHeading}>
                <span className={modalStyles.partIndex}>{String(part.partNo).padStart(2, "0")}</span>
                <div className={modalStyles.partCopy}><b>{part.title}</b><small>{examSkillLabels[part.skill] ?? part.skill} · {secondsLabel(part.timeLimitSec)} · {part.sections.length} Section · {Number(part.rawPoints).toLocaleString("vi-VN")} điểm thô</small></div>
                <span className={modalStyles.detailPoints}>{weightToPoints(part.weightPct).toLocaleString("vi-VN")} điểm</span>
              </div>
              {part.sections.length > 0 && <div className={modalStyles.detailSections}>{part.sections.map((section) => <div className={modalStyles.detailSectionRow} key={section.id}>
                <span className={modalStyles.sectionCode}>{section.code}</span><span className={modalStyles.sectionName}>{section.title || "Chưa đặt tên"}</span><small>{section.items.length} câu</small>
              </div>)}</div>}
            </article>)}</div> : <div className={modalStyles.detailEmpty}>Bộ đề chưa có Part.</div>}
          </div>
          <div className={modalStyles.detailSection}>
            <div className={modalStyles.sectionTitle}><h3>Quy định thi</h3><span>{detail.rules.length}</span></div>
            {detail.rules.length ? <ol className={modalStyles.detailRules}>{detail.rules.map((rule) => <li key={rule.id}><span>{String(rule.orderNo).padStart(2, "0")}</span><p>{rule.ruleText}</p></li>)}</ol> : <div className={modalStyles.detailEmpty}>Chưa khai báo quy định cho bộ đề này.</div>}
          </div>
        </div>}
      </section></div></Portal>}
    </div>
  );
}
