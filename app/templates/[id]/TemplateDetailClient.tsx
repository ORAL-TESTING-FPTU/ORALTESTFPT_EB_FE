"use client";
import Portal from "@/components/exam/Portal";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock3, Pencil, Plus, Trash2, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { ApiError, apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import {
  partSkillLabels,
  type PartSkill,
  type TemplateDetail,
  type TemplatePart,
  type TemplatePartSaveResponse,
  type TemplateSection,
  type TemplateSectionSaveResponse,
  type QuestionFormatGroup,
} from "@/lib/templates";

type FormRef = { id: number; formNo: string; title: string };
type Editor =
  | { kind: "part"; value: TemplatePart | null }
  | { kind: "section"; part: TemplatePart; value: TemplateSection | null };
const skills: PartSkill[] = [
  "READING",
  "LISTENING",
  "INTEGRATED",
  "VOCABULARY",
  "GRAMMAR",
  "WRITING",
  "SPEAKING",
];
const messageFor = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : "Không kết nối được với API.";
const minutes = (seconds: number | null) =>
  seconds === null
    ? "—"
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function TemplateDetailClient({
  templateId,
}: {
  templateId: number;
}) {
  const router = useRouter();
  const { current: workspaceSubject } = useSubjectWorkspace();
  const workspaceSubjectId = workspaceSubject?.id;
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [forms, setForms] = useState<FormRef[]>([]);
  const [formatGroups, setFormatGroups] = useState<QuestionFormatGroup[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [remove, setRemove] = useState<
    | { kind: "part"; part: TemplatePart }
    | { kind: "section"; part: TemplatePart; section: TemplateSection }
    | null
  >(null);
  const [editingMeta, setEditingMeta] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!workspaceSubjectId) return;
    setError("");
    try {
      const [detail, formResult, catalog] = await Promise.all([
        apiFetch<TemplateDetail>(`/api/v1/templates/${templateId}`),
        apiFetch<{ data?: FormRef[] } | FormRef[]>(
          `/api/v1/exam-forms?templateId=${templateId}&page=1&limit=100`,
        ),
        apiFetch<QuestionFormatGroup[]>(`/api/v1/question-formats?subjectId=${workspaceSubjectId}`),
      ]);
      setTemplate(detail);
      setFormatGroups(catalog);
      setForms(
        Array.isArray(formResult) ? formResult : (formResult.data ?? []),
      );
    } catch (e) {
      setError(messageFor(e));
    }
  }, [templateId, workspaceSubjectId]);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let result: { affectedExamForms?: number } = {};
      if (editor.kind === "part") {
        const body = {
          partNo: Number(data.get("partNo")),
          title: String(data.get("title")).trim(),
          skill: String(data.get("skill")),
          description: String(data.get("description")).trim() || undefined,
          timeLimitSec: Number(data.get("timeLimitSec")),
          weightPct: Number(data.get("weightPct")),
          rawPoints: Number(data.get("rawPoints")),
        };
        if (editor.value)
          result = await apiFetch<TemplatePartSaveResponse>(`/api/v1/template-parts/${editor.value.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        else
          result = await apiFetch<TemplatePartSaveResponse>(`/api/v1/templates/${templateId}/parts`, {
            method: "POST",
            body: JSON.stringify(body),
          });
      } else {
        const body = {
          code: String(data.get("code")).trim().toUpperCase(),
          orderNo: Number(data.get("orderNo")),
          title: String(data.get("title")).trim(),
          instructions: String(data.get("instructions")).trim(),
          prepTimeSec: Number(data.get("prepTimeSec")) || null,
          timeLimitSec: Number(data.get("timeLimitSec")),
          maxPoints: Number(data.get("maxPoints")),
          allowedQuestionFormats: data.getAll("allowedQuestionFormats").map(String),
        };
        if (editor.value)
          result = await apiFetch<TemplateSectionSaveResponse>(`/api/v1/template-sections/${editor.value.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        else
          result = await apiFetch<TemplateSectionSaveResponse>(`/api/v1/template-parts/${editor.part.id}/sections`, {
            method: "POST",
            body: JSON.stringify(body),
          });
      }
      setEditor(null);
      if (typeof result.affectedExamForms === "number") {
        setNotice(`Đã cập nhật cho ${result.affectedExamForms} bộ đề.`);
      }
      await load();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  async function deleteStructure() {
    if (!remove) return;
    setBusy(true);
    setError("");
    try {
      if (remove.kind === "part")
        await apiFetch(`/api/v1/template-parts/${remove.part.id}`, {
          method: "DELETE",
        });
      else
        await apiFetch(`/api/v1/template-sections/${remove.section.id}`, {
          method: "DELETE",
        });
      setRemove(null);
      await load();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveMeta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!template) return;
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/templates/${template.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          code: String(fd.get("code")).trim().toUpperCase(),
          name: String(fd.get("name")).trim(),
          description: String(fd.get("description")).trim() || undefined,
          totalMinutes: Number(fd.get("totalMinutes")),
          testingMinutes: Number(fd.get("testingMinutes")),
          isActive: fd.get("isActive") === "on",
        }),
      });
      setEditingMeta(false);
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
              <Link href="/templates" className="template-back">
                <ArrowLeft size={15} />
                Danh sách template
              </Link>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                {template
                  ? `${template.subject.code} · ${template.code}`
                  : "TEMPLATE ĐỀ THI"}
              </div>
              <h1>{template?.name ?? "Chi tiết template"}</h1>
              <p>
                {template?.description ||
                  "Quản lý cấu trúc part và section cho các bộ đề mới."}
              </p>
            </div>
            <div className="heading-actions">
              <button
                className="secondary-button"
                onClick={() =>
                  router.push(`/questions?templateId=${templateId}`)
                }
              >
                Xem câu hỏi
              </button>
              <button
                className="primary-button"
                onClick={() => setEditingMeta(true)}
              >
                <Pencil size={15} />
                Sửa thông tin
              </button>
            </div>
          </div>
          {error && (
            <div className="api-error" role="alert">
              {error}
            </div>
          )}
          {template && (
            <>
              <div className="template-summary">
                <span>
                  <small>Môn học</small>
                  <b>
                    {template.subject.code} · {template.subject.name}
                  </b>
                </span>
                <span>
                  <small>Mã template</small>
                  <b>{template.code}</b>
                </span>
                <span>
                  <small>Trạng thái</small>
                  <b>
                    <i
                      className={`status-pill ${template.isActive ? "status-active" : "status-inactive"}`}
                    >
                      {template.isActive ? "Đang hoạt động" : "Đã tắt"}
                    </i>
                  </b>
                </span>
                <span>
                  <small>Cấu trúc</small>
                  <b>
                    {template._count.parts} part · {template._count.sections}{" "}
                    section
                  </b>
                </span>
                <span>
                  <small>Bộ đề sử dụng</small>
                  <b>{template._count.examForms}</b>
                </span>
              </div>
              <div className="settings-note">
                <Clock3 size={16} />
                Thay đổi cấu trúc sẽ áp dụng cho {template._count.examForms} bộ đề đang sử dụng template này.
              </div>
              {notice && <div className="management-notice" role="status">{notice}</div>}
              <section className="question-panel management-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-title-line">
                      <h2>Cấu trúc đề thi</h2>
                      <span className="count-pill">
                        {template.parts.length} part
                      </span>
                    </div>
                    <p>
                      Thời gian nhập theo giây; phần xem trước hiển thị
                      phút:giây.
                    </p>
                  </div>
                  <button
                    className="primary-button"
                    onClick={() => setEditor({ kind: "part", value: null })}
                  >
                    <Plus size={15} />
                    Thêm part
                  </button>
                </div>
                <div className="template-parts">
                  {template.parts.map((part) => (
                    <article className="template-part-card" key={part.id}>
                      <header>
                        <div className="template-part-title">
                          <span className="part-index">
                            {String(part.partNo).padStart(2, "0")}
                          </span>
                          <div>
                            <h3>
                              Part {part.partNo} · {part.title}
                            </h3>
                            <p>
                              {partSkillLabels[part.skill]} ·{" "}
                              {minutes(part.timeLimitSec)} · {part.weightPct}% ·{" "}
                              {part.rawPoints} điểm
                            </p>
                          </div>
                        </div>
                        <div className="management-actions">
                          <button
                            onClick={() =>
                              setEditor({ kind: "part", value: part })
                            }
                            title="Sửa part"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setRemove({ kind: "part", part })}
                            title="Xóa part"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </header>
                      <div className="template-section-list">
                        {part.sections.map((section) => (
                          <div
                            className="template-section-row"
                            key={section.id}
                          >
                            <div>
                              <b>
                                {section.code} · {section.title}
                              </b>
                              <small>
                                {minutes(section.timeLimitSec)} · Chuẩn bị{" "}
                                {minutes(section.prepTimeSec)} ·{" "}
                                {section.maxPoints} điểm · {section.allowedQuestionFormats?.length ? `${section.allowedQuestionFormats.length} dạng` : "mọi dạng"}
                              </small>
                              <p title={section.instructions}>
                                {section.instructions || "Không có hướng dẫn"}
                              </p>
                            </div>
                            <div className="management-actions">
                              <button
                                onClick={() =>
                                  setEditor({
                                    kind: "section",
                                    part,
                                    value: section,
                                  })
                                }
                                title="Sửa section"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                onClick={() =>
                                  setRemove({ kind: "section", part, section })
                                }
                                title="Xóa section"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                        {!part.sections.length && (
                          <div className="detail-empty">Chưa có section.</div>
                        )}
                      </div>
                      <button
                        className="text-action"
                        onClick={() =>
                          setEditor({ kind: "section", part, value: null })
                        }
                      >
                        <Plus size={13} /> Thêm section
                      </button>
                    </article>
                  ))}
                  {!template.parts.length && (
                    <div className="empty-state">
                      Chưa có part. Thêm part đầu tiên để xác định cấu trúc
                      template.
                    </div>
                  )}
                </div>
              </section>
              <section className="question-panel management-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Bộ đề liên kết</h2>
                    <p>
                      Các bộ đề này đã sao chép cấu trúc tại thời điểm được tạo.
                    </p>
                  </div>
                  <span className="count-pill">{forms.length}</span>
                </div>
                {forms.length ? (
                  <div className="template-linked-forms">
                    {forms.map((f) => (
                      <Link key={f.id} href={`/exam-forms/${f.id}/configure`}>
                        <b>{f.formNo}</b>
                        <span>{f.title}</span>
                        <small>Mở cấu hình →</small>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="detail-empty">
                    Chưa có bộ đề dùng template này.
                  </div>
                )}
              </section>
            </>
          )}
          {editingMeta && template && (
            <Portal><div
              className="modal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && !busy)
                  setEditingMeta(false);
              }}
            >
              <section className="question-modal management-modal">
                <div className="modal-header">
                  <div>
                    <span className="modal-kicker">EXAM TEMPLATE</span>
                    <h2>Chỉnh sửa template</h2>
                    <p>Môn học được khóa sau khi tạo template.</p>
                  </div>
                  <button
                    className="icon-button"
                    onClick={() => setEditingMeta(false)}
                    aria-label="Đóng"
                  >
                    <X size={17} />
                  </button>
                </div>
                <form onSubmit={(e) => void saveMeta(e)}>
                  <div className="form-grid">
                    <label className="form-full">
                      Môn học
                      <input
                        disabled
                        value={`${template.subject.code} · ${template.subject.name}`}
                      />
                    </label>
                    <label>
                      Mã template
                      <input
                        name="code"
                        required
                        maxLength={30}
                        defaultValue={template.code}
                      />
                    </label>
                    <label>
                      Tên template
                      <input
                        name="name"
                        required
                        maxLength={150}
                        defaultValue={template.name}
                      />
                    </label>
                    <label>
                      Tổng thời lượng (phút)
                      <input
                        name="totalMinutes"
                        type="number"
                        min="1"
                        step="1"
                        required
                        defaultValue={template.totalMinutes}
                      />
                    </label>
                    <label>
                      Thời gian làm bài (phút)
                      <input
                        name="testingMinutes"
                        type="number"
                        min="1"
                        step="1"
                        required
                        defaultValue={template.testingMinutes}
                      />
                    </label>
                    <label className="form-full">
                      Mô tả
                      <textarea
                        name="description"
                        defaultValue={template.description ?? ""}
                      />
                    </label>
                    <label className="management-checkbox form-full">
                      <input
                        name="isActive"
                        type="checkbox"
                        defaultChecked={template.isActive}
                      />{" "}
                      Đang hoạt động
                    </label>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setEditingMeta(false)}
                    >
                      Hủy
                    </button>
                    <button className="primary-button" disabled={busy}>
                      {busy ? "Đang lưu..." : "Lưu template"}
                    </button>
                  </div>
                </form>
              </section>
            </div></Portal>
          )}
          {editor && (
            <Portal><div
              className="modal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && !busy) setEditor(null);
              }}
            >
              <section className="question-modal management-modal">
                <div className="modal-header">
                  <div>
                    <span className="modal-kicker">CẤU TRÚC TEMPLATE</span>
                    <h2>
                      {editor.value ? "Chỉnh sửa" : "Thêm"}{" "}
                      {editor.kind === "part" ? "part" : "section"}
                    </h2>
                    <p>Thời gian nhập theo giây.</p>
                  </div>
                  <button
                    className="icon-button"
                    onClick={() => setEditor(null)}
                    aria-label="Đóng"
                  >
                    <X size={17} />
                  </button>
                </div>
                <form onSubmit={(e) => void save(e)}>
                  <div className="form-grid">
                    {editor.kind === "part" ? (
                      <>
                        <label>
                          Số part
                          <input
                            name="partNo"
                            type="number"
                            min="1"
                            required
                            defaultValue={
                              editor.value?.partNo ??
                              (template?.parts.length ?? 0) + 1
                            }
                          />
                        </label>
                        <label>
                          Tên part
                          <input
                            name="title"
                            required
                            defaultValue={editor.value?.title ?? ""}
                          />
                        </label>
                        <label>
                          Kỹ năng
                          <DropdownSelect
                            name="skill"
                            ariaLabel="Kỹ năng"
                            className="dropdown-field"
                            defaultValue={editor.value?.skill ?? "READING"}
                            options={skills.map((skill) => ({
                              value: skill,
                              label: partSkillLabels[skill],
                            }))}
                          />
                        </label>
                        <label>
                          Thời gian (giây)
                          <input
                            name="timeLimitSec"
                            type="number"
                            min="0"
                            required
                            defaultValue={editor.value?.timeLimitSec ?? 0}
                          />
                        </label>
                        <label>
                          Tỷ trọng (%)
                          <input
                            name="weightPct"
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            required
                            defaultValue={editor.value?.weightPct ?? 0}
                          />
                        </label>
                        <label>
                          Điểm thô
                          <input
                            name="rawPoints"
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            defaultValue={editor.value?.rawPoints ?? 0}
                          />
                        </label>
                        <label className="form-full">
                          Mô tả
                          <textarea
                            name="description"
                            defaultValue={editor.value?.description ?? ""}
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label>
                          Mã section
                          <input
                            name="code"
                            required
                            maxLength={10}
                            defaultValue={editor.value?.code ?? ""}
                          />
                        </label>
                        <label>
                          Thứ tự
                          <input
                            name="orderNo"
                            type="number"
                            min="1"
                            required
                            defaultValue={
                              editor.value?.orderNo ??
                              editor.part.sections.length + 1
                            }
                          />
                        </label>
                        <label className="form-full">
                          Tên section
                          <input
                            name="title"
                            required
                            defaultValue={editor.value?.title ?? ""}
                          />
                        </label>
                        <label>
                          Thời gian (giây)
                          <input
                            name="timeLimitSec"
                            type="number"
                            min="0"
                            required
                            defaultValue={editor.value?.timeLimitSec ?? 0}
                          />
                        </label>
                        <label>
                          Thời gian chuẩn bị (giây)
                          <input
                            name="prepTimeSec"
                            type="number"
                            min="0"
                            defaultValue={editor.value?.prepTimeSec ?? ""}
                          />
                        </label>
                        <label>
                          Điểm tối đa
                          <input
                            name="maxPoints"
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            defaultValue={editor.value?.maxPoints ?? 0}
                          />
                        </label>
                        <label className="form-full">
                          Hướng dẫn
                          <textarea
                            name="instructions"
                            defaultValue={editor.value?.instructions ?? ""}
                          />
                        </label>
                        <fieldset className="form-full question-format-config">
                          <legend>Dạng câu hỏi được phép</legend>
                          <p>Để trống nếu section này chấp nhận mọi dạng. Kho câu hỏi sẽ chỉ hiển thị các dạng đã chọn.</p>
                          <div className="question-format-groups">
                            {formatGroups.map((group) => (
                              <section key={group.code} className="question-format-group">
                                <div className="question-format-group-heading">
                                  <b>{group.label}</b>
                                  <span>{group.formats.length} dạng</span>
                                </div>
                                <div className="question-format-options">
                                  {group.formats.filter((format) => format.isActive !== false).map((format) => (
                                    <label key={format.code} className="question-format-option">
                                      <input className="question-format-checkbox" name="allowedQuestionFormats" type="checkbox" value={format.code} defaultChecked={editor.value?.allowedQuestionFormats?.includes(format.code) ?? false} />
                                      <span className="question-format-option-label">{format.label}</span>
                                      {format.requiresImage && <small className="question-format-media-badge">Ảnh</small>}
                                      {format.requiresAudio && <small className="question-format-media-badge">Audio</small>}
                                    </label>
                                  ))}
                                </div>
                              </section>
                            ))}
                          </div>

                        </fieldset>
                      </>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setEditor(null)}
                    >
                      Hủy
                    </button>
                    <button className="primary-button" disabled={busy}>
                      {busy ? "Đang lưu..." : "Lưu"}
                    </button>
                  </div>
                </form>
              </section>
            </div></Portal>
          )}
          {remove && (
            <ConfirmDeleteDialog
              title={remove.kind === "part" ? "Xóa part?" : "Xóa section?"}
              subject={
                remove.kind === "part"
                  ? `Part ${remove.part.partNo} · ${remove.part.title}`
                  : `${remove.section.code} · ${remove.section.title}`
              }
              description="Thao tác sẽ cập nhật cấu trúc template."
              warning={`Thao tác này cũng xóa cấu trúc khỏi ${template?._count.examForms ?? 0} bộ đề đang sử dụng template. Không thể xóa nếu bất kỳ bộ đề nào có câu hỏi hoặc stimuli trong cấu trúc này.`}
              confirmLabel="Xóa"
              busy={busy}
              onCancel={() => setRemove(null)}
              onConfirm={() => void deleteStructure()}
            />
          )}
        </div>
      )}
    </WorkspacePageFrame>
  );
}
