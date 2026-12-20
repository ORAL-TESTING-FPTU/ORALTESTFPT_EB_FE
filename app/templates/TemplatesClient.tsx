"use client";
import Portal from "@/components/exam/Portal";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  BookOpen,
  Copy,
  Layers3,
  Pencil,
  Plus,
  Search,
  X,
} from "@/lib/icons";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject } from "@/lib/subjects";
import type { ExamTemplate } from "@/lib/templates";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import { useGlobalSemesterSelection } from "@/lib/global-semester";
import { getSessionAccount } from "@/lib/session";

const matchesSemesterFilter = (template: ExamTemplate, filter: string) => filter === "ALL" || (filter === "SHARED" ? template.semesterId == null : template.semesterId == null || String(template.semesterId) === filter);

const messageFor = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : "Không kết nối được với API.";

export default function TemplatesPage({
  initialSubjectId = "",
}: {
  initialSubjectId?: string;
}) {
  const router = useRouter();
  const workspace = useSubjectWorkspace();
  const activeSubjects = workspace.subjects;
  const currentSubjectId = workspace.current?.id;
  const switchSubject = workspace.switchSubject;
  const workspaceReady = !workspace.loading && workspace.current !== null;
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [templates, setTemplates] = useState<ExamTemplate[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [globalSemesterId] = useGlobalSemesterSelection();
  const subjectId = String(currentSubjectId ?? "");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ExamTemplate | "new" | null>(null);
  const [createDefaults, setCreateDefaults] = useState({
    subjectId: "",
    sourceTemplateId: "",
    code: "",
    name: "",
    totalMinutes: "60",
    testingMinutes: "50",
  });
  const [cloning, setCloning] = useState<ExamTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canManageTemplates, setCanManageTemplates] = useState(false);
  useEffect(() => {
    let active = true;
    void getSessionAccount().then((account) => {
      if (active) setCanManageTemplates(account.role === "ADMIN" || account.role === "MANAGER");
    }).catch(() => { if (active) setCanManageTemplates(false); });
    return () => { active = false; };
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const [subjectRows, rows, semesterRows] = await Promise.all([
        apiFetch<Subject[]>("/api/v1/subjects", { signal: controller.signal }),
        apiFetch<ExamTemplate[]>(`/api/v1/templates?subjectId=${currentSubjectId}`, { signal: controller.signal }),
        apiFetch<AcademicSemester[]>("/api/v1/academic-semesters", { signal: controller.signal }),
      ]);
      setSubjects(subjectRows);
      setTemplates(rows);
      const orderedSemesters = sortSemestersNewestFirst(semesterRows);
      setSemesters(orderedSemesters);
    } catch (e) {
      setError(controller.signal.aborted ? "Kết nối máy chủ quá lâu. Kiểm tra API rồi thử tải lại." : messageFor(e));
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }, [currentSubjectId]);
  useEffect(() => {
    if (!workspaceReady) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load, workspaceReady]);
  useEffect(() => {
    if (!workspaceReady || !initialSubjectId || !activeSubjects.length) return;
    const requested = activeSubjects.find((subject) => String(subject.id) === initialSubjectId);
    if (requested && String(requested.id) !== String(currentSubjectId)) switchSubject(requested.id);
    const timer = window.setTimeout(() => router.replace("/templates", { scroll: false }), 0);
    return () => window.clearTimeout(timer);
  }, [initialSubjectId, activeSubjects, currentSubjectId, switchSubject, router, workspaceReady]);
  const visibleBySubject = useMemo(() => {
    const query = search.trim().toLowerCase();
    const currentSemester = semesters.find((semester) => semester.isCurrent) ?? semesters[0];
    const semesterFilter = globalSemesterId === "ALL" ? "ALL" : globalSemesterId && semesters.some((semester) => String(semester.id) === globalSemesterId) ? globalSemesterId : String(currentSemester?.id ?? "ALL");
    return subjects
      .filter((subject) => String(subject.id) === subjectId)
      .map((subject) => ({
        subject,
        templates: templates.filter((template) =>
          template.subjectId === subject.id && matchesSemesterFilter(template, semesterFilter) &&
          `${template.code} ${template.name} ${template.subject.code} ${template.subject.name}`.toLowerCase().includes(query),
        ),
      }))
      .filter(({ templates: subjectTemplates }) => !query && semesterFilter === "ALL" || subjectTemplates.length > 0);
  }, [subjects, templates, subjectId, search, semesters, globalSemesterId]);
  const scopedTemplates = templates.filter((template) => String(template.subjectId) === subjectId);
  const totalParts = scopedTemplates.reduce((n, t) => n + t._count.parts, 0);
  const inUse = scopedTemplates.reduce((n, t) => n + t._count.examForms, 0);

  function startCreate(subject?: Subject, source?: ExamTemplate) {
    const targetSubject = subject ?? workspace.current;
    const subjectPrefix = targetSubject?.code.trim().toUpperCase() ?? "";
    const usedIds = templates
      .filter((template) => template.subjectId === targetSubject?.id)
      .map((template) => template.code.toUpperCase())
      .filter((code) => code.startsWith(`${subjectPrefix}-`))
      .map((code) => Number(code.slice(subjectPrefix.length + 1)))
      .filter(Number.isSafeInteger);
    let nextId = Math.max(0, ...usedIds) + 1;
    while (templates.some((template) => template.subjectId === targetSubject?.id && template.code.toUpperCase() === `${subjectPrefix}-${String(nextId).padStart(3, "0")}`)) nextId += 1;
    setCreateDefaults({
      subjectId: String(targetSubject?.id ?? ""),
      sourceTemplateId: String(source?.id ?? ""),
      code: String(nextId).padStart(3, "0"),
      name: source ? `${source.name} (bản sao)` : "",
      totalMinutes: String(source?.totalMinutes ?? 60),
      testingMinutes: String(source?.testingMinutes ?? 50),
    });
    setEditing("new");
  }

  async function cloneTemplate() {
    if (!cloning) return;
    const subjectPrefix = cloning.subject.code.trim().toUpperCase();
    const usedIds = templates
      .filter((template) => template.subjectId === cloning.subjectId)
      .map((template) => template.code.toUpperCase())
      .filter((code) => code.startsWith(`${subjectPrefix}-`))
      .map((code) => Number(code.slice(subjectPrefix.length + 1)))
      .filter(Number.isSafeInteger);
    let nextId = Math.max(0, ...usedIds) + 1;
    while (templates.some((template) => template.subjectId === cloning.subjectId && template.code.toUpperCase() === `${subjectPrefix}-${String(nextId).padStart(3, "0")}`)) nextId += 1;

    setBusy(true);
    setError("");
    try {
      const created = await apiFetch<{ id: number }>("/api/v1/templates", {
        method: "POST",
        body: JSON.stringify({
          subjectId: cloning.subjectId,
          semesterId: cloning.semesterId ?? createSemesterId,
          code: `${subjectPrefix}-${String(nextId).padStart(3, "0")}`,
          name: cloning.name,
          description: cloning.description ?? undefined,
          totalMinutes: cloning.totalMinutes,
          testingMinutes: cloning.testingMinutes,
          isActive: cloning.isActive,
          sourceTemplateId: cloning.id,
        }),
      });
      setCloning(null);
      router.push(`/templates/${created.id}`);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  const copyTemplateOptions = useMemo(() => {
    const selectedSubjectId = Number(subjectId);
    return [...templates]
      .sort((a, b) => a.code.localeCompare(b.code))
      .filter((template) => template.subjectId === selectedSubjectId)
      .map((template) => ({
        value: String(template.id),
        label: `${template.code} – ${template.name} · ${template.semester ? `${template.semester.name} (${template.semester.code})${template.semester.isActive ? "" : " (đã tắt)"}` : "Dùng chung"}`,
      }));
  }, [templates, subjectId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentSemester = semesters.find((semester) => semester.isCurrent) ?? semesters[0];
    const selectedSemesterId = String(data.get("semesterId") ?? (editing === "new" ? (globalSemesterId && globalSemesterId !== "ALL" ? globalSemesterId : currentSemester?.id ?? "") : ""));
    if (editing === "new" && !semesters.some((semester) => String(semester.id) === selectedSemesterId)) {
      setError("Vui lòng chọn học kỳ cho Template mới.");
      return;
    }
    const body = {
      subjectId: Number(data.get("subjectId")),
      semesterId: editing === "new" ? Number(selectedSemesterId) : editing ? (editing._count.examForms > 0 ? editing.semesterId : (selectedSemesterId ? Number(selectedSemesterId) : null)) : null,
      code: editing === "new"
        ? `${workspace.current?.code.trim().toUpperCase() ?? ""}-${String(data.get("templateId")).trim().replace(/\D/g, "").padStart(3, "0")}`
        : String(data.get("code")).trim().toUpperCase(),
      name: String(data.get("name")).trim(),
      description: String(data.get("description")).trim() || undefined,
      totalMinutes: Number(data.get("totalMinutes")),
      testingMinutes: Number(data.get("testingMinutes")),
      isActive: data.get("isActive") === "on",
      ...(editing === "new" && createDefaults.sourceTemplateId
        ? { sourceTemplateId: Number(createDefaults.sourceTemplateId) }
        : {}),
    };
    setBusy(true);
    setError("");
    try {
      if (editing === "new") {
        const created = await apiFetch<{ id: number }>("/api/v1/templates", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setEditing(null);
        router.push(`/templates/${created.id}`);
        return;
      } else if (editing) {
        await apiFetch(`/api/v1/templates/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            code: body.code,
            semesterId: body.semesterId,
            name: body.name,
            description: body.description,
            totalMinutes: body.totalMinutes,
            testingMinutes: body.testingMinutes,
            isActive: body.isActive,
          }),
        });
      }
      setEditing(null);
      await load();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(t: ExamTemplate) {
    try {
      await apiFetch(`/api/v1/templates/${t.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !t.isActive }),
      });
      await load();
    } catch (e) {
      setError(messageFor(e));
    }
  }
  const currentSemester = semesters.find((semester) => semester.isCurrent) ?? semesters[0];
  const createSemesterId = globalSemesterId && globalSemesterId !== "ALL" && semesters.some((semester) => String(semester.id) === globalSemesterId) ? globalSemesterId : String(currentSemester?.id ?? "");
  const templateToolbar = (
    <div className="management-toolbar template-management-toolbar">
      <span className="exam-code template-subject-chip">{workspace.current?.code} · {workspace.current?.name}</span>
      <label className="table-search template-search">
        <Search size={15} />
        <input
          className="template-search-input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm kiếm"
        />
      </label>
    </div>
  );
  if (!workspaceReady) {
    return (
      <WorkspacePageFrame active="templates" title="Template đề thi">
        {() => <div className="content-wrap"><div className="empty-state">Đang tải không gian môn học...</div></div>}
      </WorkspacePageFrame>
    );
  }

  return (
    <WorkspacePageFrame active="templates" title="Template đề thi">
      {() => (
        <div className="content-wrap template-workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                Quản lý cấu trúc đề
              </div>
              <h1>Template đề thi</h1>
              <p>
                Quản lý cấu trúc đề thi dùng chung cho các bộ đề của từng môn
                học.
              </p>
            </div>
            {canManageTemplates && <div className="heading-actions">
              <button
                className="primary-button"
                onClick={() =>
                  startCreate(
                    subjects.find((subject) => subject.id === workspace.current?.id),
                  )
                }
                disabled={!workspace.current}
              >
                <Plus size={16} />
                Tạo template
              </button>
            </div>}
          </div>
          {error && (
            <div className="api-error" role="alert">
              {error}
            </div>
          )}
          <section className="stats-grid">
            <article className="stat-card">
              <div className="stat-top">
                Tổng template
                <Layers3 size={17} />
              </div>
              <div className="stat-value">{scopedTemplates.length}</div>
              <div className="stat-foot">Trong {workspace.current?.code ?? "môn học"}</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Đang hoạt động
                <BookOpen size={17} />
              </div>
              <div className="stat-value">
                {scopedTemplates.filter((t) => t.isActive).length}
              </div>
              <div className="stat-foot">Có thể tạo bộ đề</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Tổng part
                <Layers3 size={17} />
              </div>
              <div className="stat-value">{totalParts}</div>
              <div className="stat-foot">Trên tất cả template</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Bộ đề đang dùng
                <BookOpen size={17} />
              </div>
              <div className="stat-value">{inUse}</div>
              <div className="stat-foot">Liên kết tới template</div>
            </article>
          </section>
          {loading && (
            <section className="question-panel management-panel template-list-panel">
              {templateToolbar}
              <div className="template-loading-state" role="status" aria-live="polite"><div className="template-loading-caption"><i aria-hidden="true" />Đang tải danh sách template...</div><div className="template-loading-table" aria-hidden="true"><div className="template-loading-row template-loading-header"><i /><i /><i /><i /><i /><i /><i /></div>{[0, 1, 2].map((row) => <div className="template-loading-row" key={row}><i className="template-skeleton template-skeleton-code" /><i className="template-skeleton template-skeleton-name" /><i className="template-skeleton template-skeleton-count" /><i className="template-skeleton template-skeleton-count" /><i className="template-skeleton template-skeleton-count" /><i className="template-skeleton template-skeleton-status" /><i className="template-skeleton template-skeleton-actions" /></div>)}</div></div>
            </section>
          )}
          {!loading && visibleBySubject.length === 0 && (
            <section className="question-panel management-panel template-list-panel">
              {templateToolbar}
              <div className="empty-state">
                {search
                  ? "Không tìm thấy template phù hợp."
                  : "Không tìm thấy môn học cho bộ lọc này."}
              </div>
            </section>
          )}
          {!loading && visibleBySubject.map(({ subject, templates: rows }) => (
            <section
              className="question-panel management-panel template-list-panel"
              key={subject.id}
            >
              <div className="panel-heading template-list-heading">
                <div>
                  <div className="panel-title-line">
                    <h2>Danh sách template</h2>
                    <span className="count-pill">
                      {rows.length} template{rows.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                {templateToolbar}
                {canManageTemplates && <button
                  className="primary-button"
                  onClick={() => startCreate(subject)}
                >
                  <Plus size={15} />
                  Tạo template
                </button>}
              </div>
              {rows.length ? (
                <div className="table-scroll">
                  <table className="mobile-card-table management-table template-table">
                    <thead>
                      <tr>
                        <th>MÃ</th>
                        <th>TÊN</th>
                        <th>PART</th>
                        <th>SECTION</th>
                        <th>HỌC KỲ</th>
                        <th>BỘ ĐỀ</th>
                        <th>TRẠNG THÁI</th>
                        <th>{canManageTemplates ? "THAO TÁC" : "XEM"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((template) => (
                        <tr
                          key={template.id}
                          className="subject-row-link template-clickable-row"
                          tabIndex={0}
                          aria-label={`Mở template ${template.code}, ${template.name}`}
                          onClick={() => router.push(`/templates/${template.id}`)}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              router.push(`/templates/${template.id}`);
                            }
                          }}
                        >
                          <td data-label="Mã">
                            <span className="exam-code">{template.code}</span>
                          </td>
                          <td data-label="Tên"><b>{template.name}</b></td>
                          <td data-label="Part">{template._count.parts}</td>
                          <td data-label="Section">{template._count.sections}</td>
                          <td data-label="Học kỳ">{template.semester ? `${template.semester.name} (${template.semester.code})` : "Dùng chung"}</td>
                          <td data-label="Bộ đề">{template._count.examForms}</td>
                          <td data-label="Trạng thái">
                            <span
                              className={`status-pill ${template.isActive ? "status-active" : "status-inactive"}`}
                            >
                              {template.isActive ? "Đang hoạt động" : "Đã tắt"}
                            </span>
                          </td>
                          <td
                            data-label="Thao tác"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {canManageTemplates ? <div className="management-actions">
                              <button
                                title="Chỉnh sửa"
                                aria-label={`Chỉnh sửa ${template.name}`}
                                onClick={() => setEditing(template)}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                title="Nhân bản"
                                aria-label={`Nhân bản ${template.name}`}
                                onClick={() => setCloning(template)}
                              >
                                <Copy size={14} />
                                Nhân bản
                              </button>
                              <button
                                title={template.isActive ? "Lưu trữ" : "Khôi phục"}
                                aria-label={`${template.isActive ? "Lưu trữ" : "Khôi phục"} ${template.name}`}
                                onClick={() => void toggle(template)}
                              >
                                <Archive size={14} />
                              </button>
                            </div> : <span className="muted-text">Xem template</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">Môn này chưa có template</div>
              )}
            </section>
          ))}
          {editing && (
            <Portal><div
              className="modal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && !busy) setEditing(null);
              }}
            >
              <section
                className="question-modal management-modal"
                role="dialog"
                aria-modal="true"
              >
                <div className="modal-header">
                  <div>
                    <span className="modal-kicker">Exam template</span>
                    <h2>
                      {editing === "new"
                        ? "Tạo template đề thi"
                        : "Chỉnh sửa template"}
                    </h2>
                    <p>{editing === "new" ? "Sau khi tạo, bạn sẽ vào thẳng trình soạn để thiết lập cấu trúc template." : "Mã template được lưu dưới dạng chữ in hoa."}</p>
                  </div>
                  <button
                    className="icon-button"
                    onClick={() => setEditing(null)}
                    aria-label="Đóng"
                  >
                    <X size={17} />
                  </button>
                </div>
                <form onSubmit={(e) => void save(e)}>
                  {editing === "new" && <input type="hidden" name="semesterId" value={createSemesterId} />}
                  <div className="form-grid">
                    <label className="form-full">
                      Môn học
                      {editing === "new" ? (
                        <><input value={`${workspace.current?.code ?? ""} · ${workspace.current?.name ?? ""}`} readOnly /><input type="hidden" name="subjectId" value={workspace.current?.id ?? ""} /></>
                      ) : (
                        <input
                          value={`${editing.subject.code} · ${editing.subject.name}`}
                          disabled
                        />
                      )}
                    </label>
                    {editing !== "new" && <label className="form-full">
                      Học kỳ áp dụng
                      <DropdownSelect
                        className="dropdown-field"
                        name="semesterId"
                        ariaLabel="Học kỳ áp dụng cho Template"
                        defaultValue={String(editing.semesterId ?? "")}
                        options={[
                          ...(editing.semesterId == null ? [{ value: "", label: "Dùng chung mọi học kỳ · cấu hình cũ" }] : []),
                          ...semesters.map((semester, index) => ({ value: String(semester.id), label: `${semester.name} (${semester.code})${index === 0 ? " · Mới nhất" : ""}` })),
                          ...(editing.semester && !editing.semester.isActive ? [{ value: String(editing.semester.id), label: `${editing.semester.name} (${editing.semester.code}) (đã tắt)` }] : []),
                        ]}
                        disabled={Boolean(editing._count.examForms)}
                      />
                      {editing._count.examForms > 0 && <small className="form-field-hint">Template đã được dùng để tạo Bộ đề nên không thể đổi học kỳ; hãy tạo bản sao nếu cần.</small>}
                    </label>}
                    {editing === "new" && (
                      <label className="form-full">
                        Sao chép cấu trúc từ
                        <DropdownSelect
                          className="dropdown-field"
                          ariaLabel="Sao chép cấu trúc từ template"
                          value={createDefaults.sourceTemplateId}
                          options={[
                            {
                              value: "",
                              label: "Không sao chép — bắt đầu trống",
                            },
                            ...copyTemplateOptions,
                          ]}
                          onChange={(value) =>
                            setCreateDefaults((current) => ({
                              ...current,
                              sourceTemplateId: value,
                              totalMinutes: String(templates.find((template) => String(template.id) === value)?.totalMinutes ?? 60),
                              testingMinutes: String(templates.find((template) => String(template.id) === value)?.testingMinutes ?? 50),
                            }))
                          }
                        />
                      </label>
                    )}
                    <label>
                      Mã template
                      {editing === "new" ? <>
                        <div className="template-code-control"><span>{workspace.current?.code ?? "SUBJECT"}-</span><input aria-label="ID template" name="templateId" type="number" min="1" max="999999" step="1" required value={createDefaults.code} onChange={(event) => { const code = event.currentTarget.value; setCreateDefaults((current) => ({ ...current, code })); }} /></div>
                        <small className="form-field-hint">Mã được tạo theo quy tắc MÃ MÔN-ID. Ví dụ: {workspace.current?.code ?? "PEN401"}-{createDefaults.code ? createDefaults.code.padStart(3, "0") : "001"}.</small>
                      </> : <input name="code" required maxLength={30} defaultValue={editing.code} onChange={(e) => {
                        const p = e.currentTarget.selectionStart;
                        e.currentTarget.value = e.currentTarget.value.toUpperCase();
                        e.currentTarget.setSelectionRange(p, p);
                      }} />}
                    </label>
                    <label>
                      Tên template
                      <input
                        name="name"
                        required
                        maxLength={150}
                        defaultValue={
                          editing === "new" ? createDefaults.name : editing.name
                        }
                      />
                    </label>
                    <label>
                      Tổng thời lượng (phút)
                      <input name="totalMinutes" type="number" min="1" step="1" required defaultValue={editing === "new" ? createDefaults.totalMinutes : editing.totalMinutes} key={`total-${editing === "new" ? createDefaults.totalMinutes : editing.id}`} />
                    </label>
                    <label>
                      Thời gian làm bài (phút)
                      <input name="testingMinutes" type="number" min="1" step="1" required defaultValue={editing === "new" ? createDefaults.testingMinutes : editing.testingMinutes} key={`testing-${editing === "new" ? createDefaults.testingMinutes : editing.id}`} />
                    </label>
                    <label className="form-full">
                      Mô tả
                      <textarea
                        name="description"
                        defaultValue={
                          editing === "new" ? "" : (editing.description ?? "")
                        }
                      />
                    </label>
                    <label className="management-checkbox form-full">
                      <input
                        name="isActive"
                        type="checkbox"
                        defaultChecked={editing === "new" || editing.isActive}
                      />{" "}
                      Đang hoạt động
                    </label>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setEditing(null)}
                    >
                      Hủy
                    </button>
                    <button className="primary-button" disabled={busy}>
                      {busy ? "Đang lưu..." : editing === "new" ? "Tạo và soạn template" : "Lưu thay đổi"}
                    </button>
                  </div>
                </form>
              </section>
            </div></Portal>
          )}
          {cloning && (
            <Portal>
              <div className="modal-backdrop delete-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCloning(null); }}>
                <section className="question-modal delete-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="clone-template-title" aria-describedby="clone-template-description">
                  <div className="delete-confirm-heading">
                    <span className="delete-confirm-icon"><Copy size={20} /></span>
                    <div><span className="modal-kicker">Xác nhận nhân bản</span><h2 id="clone-template-title">Nhân bản template này?</h2></div>
                    <button type="button" className="icon-button" onClick={() => setCloning(null)} disabled={busy} aria-label="Đóng"><X size={18} /></button>
                  </div>
                  <p className="delete-confirm-copy" id="clone-template-description">Tạo một bản sao giữ nguyên tên, môn học, học kỳ, trạng thái, thời lượng và toàn bộ cấu trúc Part/Section.</p>
                  <div className="delete-confirm-summary"><span>{cloning.subject.code} · {cloning.code}</span><small>{cloning.name}</small></div>
                  <div className="delete-confirm-warning"><b>Mã template mới sẽ được cấp tự động để tránh trùng. Bản gốc không thay đổi.</b></div>
                  <div className="delete-confirm-actions">
                    <button type="button" className="secondary-button" onClick={() => setCloning(null)} disabled={busy}>Hủy</button>
                    <button type="button" className="primary-button" onClick={() => void cloneTemplate()} disabled={busy}><Copy size={15} />{busy ? "Đang nhân bản..." : "Nhân bản"}</button>
                  </div>
                </section>
              </div>
            </Portal>
          )}
        </div>
      )}
    </WorkspacePageFrame>
  );
}
