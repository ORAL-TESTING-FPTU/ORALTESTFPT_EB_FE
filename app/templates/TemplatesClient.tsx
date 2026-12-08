"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Copy,
  Layers3,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { ApiError, apiFetch } from "@/lib/api";
import type { Subject } from "@/lib/subjects";
import type { ExamTemplate } from "@/lib/templates";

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
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [templates, setTemplates] = useState<ExamTemplate[]>([]);
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ExamTemplate | "new" | null>(null);
  const [createDefaults, setCreateDefaults] = useState({
    subjectId: "",
    sourceTemplateId: "",
    code: "",
    name: "",
  });
  const [deleting, setDeleting] = useState<ExamTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [subjectRows, rows] = await Promise.all([
        apiFetch<Subject[]>("/api/v1/subjects"),
        apiFetch<ExamTemplate[]>("/api/v1/templates"),
      ]);
      setSubjects(subjectRows);
      setTemplates(rows);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (subjectId) params.set("subjectId", subjectId);
    else params.delete("subjectId");
    router.replace(`/templates${params.size ? `?${params}` : ""}`, {
      scroll: false,
    });
  }, [subjectId, router]);
  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.code.localeCompare(b.code)),
    [subjects],
  );
  const visibleBySubject = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortedSubjects
      .filter((subject) => !subjectId || String(subject.id) === subjectId)
      .map((subject) => ({
        subject,
        templates: templates.filter(
          (template) =>
            template.subjectId === subject.id &&
            `${template.code} ${template.name} ${template.subject.code} ${template.subject.name}`
              .toLowerCase()
              .includes(query),
        ),
      }))
      .filter(({ subject }) => {
        if (!query) return true;
        return templates.some(
          (template) =>
            template.subjectId === subject.id &&
            `${template.code} ${template.name} ${template.subject.code} ${template.subject.name}`
              .toLowerCase()
              .includes(query),
        );
      });
  }, [sortedSubjects, templates, subjectId, search]);
  const totalParts = templates.reduce((n, t) => n + t._count.parts, 0);
  const inUse = templates.reduce((n, t) => n + t._count.examForms, 0);

  function startCreate(subject?: Subject, source?: ExamTemplate) {
    setCreateDefaults({
      subjectId: String(subject?.id ?? ""),
      sourceTemplateId: String(source?.id ?? ""),
      code: "",
      name: source ? `${source.name} (bản sao)` : "",
    });
    setEditing("new");
  }

  const copyTemplateOptions = useMemo(() => {
    const selectedSubjectId = Number(createDefaults.subjectId);
    return [...templates]
      .sort((a, b) => {
        const sameSubjectA = a.subjectId === selectedSubjectId;
        const sameSubjectB = b.subjectId === selectedSubjectId;
        if (sameSubjectA !== sameSubjectB) return sameSubjectA ? -1 : 1;
        return (
          a.subject.code.localeCompare(b.subject.code) ||
          a.code.localeCompare(b.code)
        );
      })
      .map((template) => ({
        value: String(template.id),
        label: `${template.subject.code} · ${template.code} – ${template.name}`,
      }));
  }, [templates, createDefaults.subjectId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = {
      subjectId: Number(data.get("subjectId")),
      code: String(data.get("code")).trim().toUpperCase(),
      name: String(data.get("name")).trim(),
      description: String(data.get("description")).trim() || undefined,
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
            name: body.name,
            description: body.description,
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
  async function remove() {
    if (!deleting) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/templates/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await load();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <WorkspacePageFrame active="templates" title="Template đề thi">
      {() => (
        <div className="content-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                QUẢN LÝ CẤU TRÚC ĐỀ
              </div>
              <h1>Template đề thi</h1>
              <p>
                Quản lý cấu trúc đề thi dùng chung cho các bộ đề của từng môn
                học.
              </p>
            </div>
            <div className="heading-actions">
              <button
                className="primary-button"
                onClick={() =>
                  startCreate(
                    subjects.find((subject) => String(subject.id) === subjectId),
                  )
                }
                disabled={!subjects.length}
              >
                <Plus size={16} />
                Tạo template
              </button>
            </div>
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
              <div className="stat-value">{templates.length}</div>
              <div className="stat-foot">Trong danh mục</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Đang hoạt động
                <BookOpen size={17} />
              </div>
              <div className="stat-value">
                {templates.filter((t) => t.isActive).length}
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
          <div className="management-toolbar">
            <DropdownSelect
              className="dropdown-filter"
              ariaLabel="Lọc theo môn học"
              value={subjectId}
              options={[
                { value: "", label: "Tất cả môn học" },
                ...subjects.map((subject) => ({
                  value: String(subject.id),
                  label: `${subject.code} · ${subject.name}`,
                })),
              ]}
              onChange={setSubjectId}
            />
            <label className="table-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm mã hoặc tên template..."
              />
            </label>
          </div>
          {loading && (
            <section className="question-panel management-panel">
              <div className="empty-state">Đang tải template...</div>
            </section>
          )}
          {!loading && visibleBySubject.length === 0 && (
            <section className="question-panel management-panel">
              <div className="empty-state">
                {search
                  ? "Không tìm thấy template phù hợp."
                  : "Không tìm thấy môn học cho bộ lọc này."}
              </div>
            </section>
          )}
          {!loading && visibleBySubject.map(({ subject, templates: rows }) => (
            <section
              className="question-panel management-panel"
              key={subject.id}
            >
              <div className="panel-heading">
                <div>
                  <div className="panel-title-line">
                    <h2>{subject.code} · {subject.name}</h2>
                    <span className="count-pill">
                      {rows.length} template{rows.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                <button
                  className="primary-button"
                  onClick={() => startCreate(subject)}
                >
                  <Plus size={15} />
                  Tạo template
                </button>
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
                        <th>BỘ ĐỀ</th>
                        <th>TRẠNG THÁI</th>
                        <th>THAO TÁC</th>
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
                            <div className="management-actions">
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
                                onClick={() => startCreate(subject, template)}
                              >
                                <Copy size={14} />
                                Nhân bản
                              </button>
                              <button onClick={() => void toggle(template)}>
                                {template.isActive ? "Tắt" : "Bật"}
                              </button>
                              <button
                                title="Xóa"
                                aria-label={`Xóa ${template.name}`}
                                onClick={() => setDeleting(template)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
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
            <div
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
                    <span className="modal-kicker">EXAM TEMPLATE</span>
                    <h2>
                      {editing === "new"
                        ? "Tạo template đề thi"
                        : "Chỉnh sửa template"}
                    </h2>
                    <p>Mã template được lưu dưới dạng chữ in hoa.</p>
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
                  <div className="form-grid">
                    <label className="form-full">
                      Môn học
                      {editing === "new" ? (
                        <DropdownSelect
                          name="subjectId"
                          className="dropdown-field"
                          ariaLabel="Môn học"
                          value={createDefaults.subjectId}
                          options={subjects.map((s) => ({
                            value: String(s.id),
                            label: `${s.code} · ${s.name}`,
                          }))}
                          onChange={(value) =>
                            setCreateDefaults((current) => ({
                              ...current,
                              subjectId: value,
                            }))
                          }
                        />
                      ) : (
                        <input
                          value={`${editing.subject.code} · ${editing.subject.name}`}
                          disabled
                        />
                      )}
                    </label>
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
                            }))
                          }
                        />
                      </label>
                    )}
                    <label>
                      Mã template
                      <input
                        name="code"
                        required
                        maxLength={30}
                        defaultValue={
                          editing === "new" ? createDefaults.code : editing.code
                        }
                        onChange={(e) => {
                          const p = e.currentTarget.selectionStart;
                          e.currentTarget.value =
                            e.currentTarget.value.toUpperCase();
                          e.currentTarget.setSelectionRange(p, p);
                        }}
                      />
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
                      {busy ? "Đang lưu..." : "Lưu template"}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
          {deleting && (
            <ConfirmDeleteDialog
              title="Xóa template?"
              subject={`${deleting.subject.code} · ${deleting.code}`}
              detail={deleting.name}
              description="Template sẽ bị xóa khỏi danh mục."
              warning="Không thể xóa template đang được bộ đề sử dụng. Nếu API trả về 409, bộ đề liên kết sẽ được giữ nguyên."
              confirmLabel="Xóa template"
              busy={busy}
              onCancel={() => setDeleting(null)}
              onConfirm={() => void remove()}
            />
          )}
        </div>
      )}
    </WorkspacePageFrame>
  );
}
