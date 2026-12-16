"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Eye, Plus, Save, Trash2, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import {
  ANSWER_COMPONENT_TYPES,
  COMPONENT_LABELS,
  DEFAULT_GRADING_CONFIGURATION,
  DEFAULT_MEDIA_CONFIGURATION,
  QUESTION_SKILLS,
  QUESTION_CODE_PATTERN,
  SKILL_LABELS,
  buildValidationSchema,
  normalizeQuestionCode,
  type AnswerComponent,
  type AnswerComponentType,
  type ApplicableQuestionSkill,
  type GradingConfiguration,
  type MediaConfiguration,
  type QuestionFormat,
  type QuestionSkill,
} from "@/lib/question-formats";
import { renderQuestionComponentPreview } from "@/components/question-formats/component-registry";

type GroupOption = { id: number; code: string; label: string };
export type QuestionFormatSavePayload = {
  groupId: number; code: string; label: string; description: string | null; responseMode: QuestionFormat["responseMode"];
  requiresImage: boolean; requiresAudio: boolean; primarySkill: QuestionSkill; applicableSkills: ApplicableQuestionSkill[]; componentSchema: AnswerComponent[];
  mediaConfig: MediaConfiguration; gradingConfig: GradingConfiguration; validationSchema: ReturnType<typeof buildValidationSchema>;
  status: "DRAFT" | "ACTIVE";
};
type Props = { groups: GroupOption[]; initial?: QuestionFormat | null; defaultGroupId?: number | null; defaultSkill?: QuestionSkill; saving: boolean; saveError?: string; previewOnly?: boolean; onCancel: () => void; onSave: (payload: QuestionFormatSavePayload) => void };

const STEPS = ["Thông tin", "Thành phần", "Media", "Chấm điểm", "Xem trước"];
const WRITING_COMPONENTS = new Set<AnswerComponentType>(["TEXT_INPUT", "TEXTAREA", "RICH_TEXT", "RADIO_GROUP", "CHECKBOX_GROUP", "DROPDOWN", "DRAG_DROP", "SORTABLE_LIST", "SHORT_ANSWER", "ESSAY_EDITOR"]);
const SPEAKING_COMPONENTS = new Set<AnswerComponentType>(["TEXT_INPUT", "TEXTAREA", "RICH_TEXT", "SHORT_ANSWER", "IMAGE", "AUDIO_PLAYER", "RECORDING_RESPONSE"]);
const compatibleWith = (type: AnswerComponentType, mode: QuestionFormat["responseMode"]) => (mode === "WRITE" ? WRITING_COMPONENTS : SPEAKING_COMPONENTS).has(type);
const makeComponent = (type: AnswerComponentType): AnswerComponent => ({
  id: globalThis.crypto?.randomUUID?.() ?? `component-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  type,
  label: COMPONENT_LABELS[type],
  required: true,
  instructions: "",
  ...(type === "RADIO_GROUP" || type === "CHECKBOX_GROUP" || type === "DROPDOWN" ? { minOptions: 2, maxOptions: 6 } : {}),
  ...(type === "TEXT_INPUT" || type === "TEXTAREA" || type === "RICH_TEXT" || type === "SHORT_ANSWER" || type === "ESSAY_EDITOR" ? { maxCharacters: type === "ESSAY_EDITOR" ? 5000 : 500 } : {}),
});

function PreviewComponent({ component, index }: { component: AnswerComponent; index: number }) {
  return <div className="qf-preview-component">
    <label className="qf-preview-label">{component.label}{component.required && <span aria-label="Bắt buộc"> *</span>}</label>
    {renderQuestionComponentPreview(component)}
    {component.instructions && <small className="qf-preview-help">{component.instructions}</small>}
    {(component.minWords || component.maxWords || component.maxCharacters) && <small className="qf-preview-limit">{component.minWords ? `Tối thiểu ${component.minWords} từ` : ""}{component.minWords && component.maxWords ? " · " : ""}{component.maxWords ? `Tối đa ${component.maxWords} từ` : ""}{(component.minWords || component.maxWords) && component.maxCharacters ? " · " : ""}{component.maxCharacters ? `Tối đa ${component.maxCharacters} ký tự` : ""}</small>}
    <span className="sr-only">Thành phần xem trước {index + 1}</span>
  </div>;
}

export default function QuestionFormatBuilder({ groups, initial, defaultGroupId, defaultSkill = "READING", saving, saveError, previewOnly = false, onCancel, onSave }: Props) {
  const [step, setStep] = useState(previewOnly ? 4 : 0);
  const [label, setLabel] = useState(initial?.label ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [groupId, setGroupId] = useState(String(initial?.groupId ?? defaultGroupId ?? groups[0]?.id ?? ""));
  const [primarySkill, setPrimarySkill] = useState<QuestionSkill>(initial?.primarySkill ?? initial?.applicableSkills.find((skill): skill is QuestionSkill => QUESTION_SKILLS.includes(skill as QuestionSkill)) ?? defaultSkill);
  const [secondarySkills, setSecondarySkills] = useState<QuestionSkill[]>(initial?.applicableSkills.filter((skill): skill is QuestionSkill => QUESTION_SKILLS.includes(skill as QuestionSkill) && skill !== (initial?.primarySkill ?? initial?.applicableSkills.find((entry): entry is QuestionSkill => QUESTION_SKILLS.includes(entry as QuestionSkill)))) ?? []);
  const [responseMode, setResponseMode] = useState<QuestionFormat["responseMode"]>(initial?.responseMode ?? "WRITE");
  const [components, setComponents] = useState<AnswerComponent[]>(initial?.componentSchema ?? []);
  const [media, setMedia] = useState<MediaConfiguration>(initial?.mediaConfig ?? DEFAULT_MEDIA_CONFIGURATION);
  const [grading, setGrading] = useState<GradingConfiguration>(initial?.gradingConfig ?? DEFAULT_GRADING_CONFIGURATION);
  const [validation, setValidation] = useState("");
  const [componentType, setComponentType] = useState<AnswerComponentType>("TEXT_INPUT");
  const codeLocked = Boolean(initial?.id && initial.usageCount > 0);
  const normalizedCode = normalizeQuestionCode(code);
  const selectedGroup = groups.find((group) => group.id === Number(groupId));
  const canPublish = Boolean(label.trim() && normalizedCode && groupId && primarySkill && components.length && components.every((component) => compatibleWith(component.type, responseMode)));
  const stepTitle = useMemo(() => STEPS[step], [step]);

  function updateComponent(id: string, update: Partial<AnswerComponent>) {
    setComponents((current) => current.map((component) => component.id === id ? { ...component, ...update } : component));
  }
  function moveComponent(index: number, direction: -1 | 1) {
    setComponents((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex]!, next[index]!];
      return next;
    });
  }
  function nextStep() {
    setValidation("");
    if (step === 0 && (!label.trim() || !QUESTION_CODE_PATTERN.test(normalizedCode) || !groupId || !primarySkill)) {
      setValidation("Mã cần viết hoa không dấu, dùng A–Z, 0–9 và dấu gạch dưới giữa các cụm.");
      return;
    }
    if (step === 1 && components.length === 0) {
      setValidation("Thêm ít nhất một thành phần trả lời để xem trước dạng câu hỏi.");
      return;
    }
    if (step === 1 && components.some((component) => !compatibleWith(component.type, responseMode))) {
      setValidation("Một hoặc nhiều thành phần không tương thích với kiểu trả lời đã chọn. Hãy đổi kiểu trả lời hoặc xóa thành phần đó.");
      return;
    }
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  }
  function save(status: "DRAFT" | "ACTIVE") {
    if (!label.trim() || !QUESTION_CODE_PATTERN.test(normalizedCode) || !groupId) {
      setStep(0);
      setValidation("Tên, nhóm là bắt buộc; mã phải theo định dạng CHU_VIET_HOA và không trùng trong môn học.");
      return;
    }
    if (status === "ACTIVE" && !canPublish) {
      setStep(primarySkill ? 1 : 0);
      setValidation("Để xuất bản, hãy chọn kỹ năng và thêm ít nhất một thành phần trả lời.");
      return;
    }
    const mediaConfig = {
      ...media,
      image: { ...media.image, required: media.image.enabled && media.image.required },
      audio: { ...media.audio, required: media.audio.enabled && media.audio.required },
      recordingRequired: media.recordingRequired && components.some((component) => component.type === "RECORDING_RESPONSE"),
    };
    onSave({
      groupId: Number(groupId),
      code: normalizedCode,
      label: label.trim(),
      description: description.trim() || null,
      responseMode: components.some((component) => component.type === "RECORDING_RESPONSE") ? "SPEAK_ALOUD" : responseMode,
      requiresImage: mediaConfig.image.required,
      requiresAudio: mediaConfig.audio.required,
      primarySkill,
      applicableSkills: [primarySkill, ...secondarySkills.filter((skill) => skill !== primarySkill)],
      componentSchema: components,
      mediaConfig,
      gradingConfig: grading,
      validationSchema: buildValidationSchema(components),
      status,
    });
  }

  return <div className="qf-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="qf-builder" role="dialog" aria-modal="true" aria-labelledby="qf-builder-title">
      <header className="qf-builder-header">
        <div><span className="qf-kicker">{previewOnly ? "XEM TRƯỚC" : initial ? "CHỈNH SỬA CẤU HÌNH" : "QUESTION TYPE BUILDER"}</span><h2 id="qf-builder-title">{previewOnly ? "Xem trước dạng câu hỏi" : initial ? "Cấu hình dạng câu hỏi" : "Tạo dạng câu hỏi"}</h2><p>{selectedGroup ? `${selectedGroup.code} · ${selectedGroup.label}` : "Cấu hình dạng câu hỏi theo từng bước"}</p></div>
        <button className="qf-icon-button" type="button" onClick={onCancel} aria-label="Đóng"><X size={19} /></button>
      </header>
      {!previewOnly && <nav className="qf-stepper" aria-label="Các bước cấu hình">
        {STEPS.map((item, index) => <button key={item} type="button" className={`qf-step${index === step ? " is-current" : ""}${index < step ? " is-complete" : ""}`} onClick={() => { if (index < step) setStep(index); }} aria-current={index === step ? "step" : undefined}><span>{index < step ? <Check size={14} /> : index + 1}</span>{item}</button>)}
      </nav>}
      <div className="qf-builder-body">
        <div className="qf-step-heading"><span>BƯỚC {step + 1} / {STEPS.length}</span><h3>{stepTitle}</h3></div>
        {saveError && <p className="qf-validation" role="alert">{saveError}</p>}{validation && <p className="qf-validation" role="alert">{validation}</p>}
        {step === 0 && <div className="qf-form-grid">
          <label className="qf-full">Tên dạng câu hỏi<input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={150} placeholder="Ví dụ: Chọn một đáp án" autoFocus /></label>
          <label>Mã định danh<input value={code} onChange={(event) => setCode(normalizeQuestionCode(event.target.value))} disabled={codeLocked} maxLength={64} pattern="[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*" title="Dùng chữ in hoa A–Z, số 0–9 và dấu gạch dưới giữa các cụm." placeholder="Ví dụ: MCQ_SINGLE" /><small>{codeLocked ? "Mã đã khóa vì đang được dùng trong kho câu hỏi." : "A–Z, 0–9, dạng CHU_VIET_HOA; mã duy nhất trong môn học. Tên tiếng Việt được bỏ dấu khi chuẩn hóa."}</small></label>
          <label>Nhóm quản lý<DropdownSelect value={groupId} onChange={setGroupId} options={groups.map((group) => ({ value: String(group.id), label: `${group.label} · ${group.code}` }))} ariaLabel="Nhóm quản lý" className="dropdown-field" /></label>
          <label className="qf-full">Mô tả<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={1000} placeholder="Mục đích và cách sử dụng dạng câu hỏi này" /></label>
          <label>Kỹ năng chính<DropdownSelect value={primarySkill} onChange={(value) => { const next = value as QuestionSkill; setPrimarySkill(next); setSecondarySkills((current) => Array.from(new Set([...current, primarySkill])).filter((skill) => skill !== next)); }} options={QUESTION_SKILLS.map((skill) => ({ value: skill, label: SKILL_LABELS[skill] }))} ariaLabel="Kỹ năng chính" className="dropdown-field" /></label>
          <fieldset className="qf-full qf-skill-fieldset"><legend>Kỹ năng phụ</legend><div className="qf-choice-grid">{QUESTION_SKILLS.filter((skill) => skill !== primarySkill).map((skill) => <label key={skill} className="qf-choice"><input type="checkbox" checked={secondarySkills.includes(skill)} onChange={(event) => setSecondarySkills((current) => event.target.checked ? [...current, skill] : current.filter((value) => value !== skill))} />{SKILL_LABELS[skill]}</label>)}</div></fieldset>
          <label>Kiểu trả lời mặc định<DropdownSelect value={responseMode} onChange={(value) => setResponseMode(value as QuestionFormat["responseMode"])} options={[{ value: "WRITE", label: "Trả lời viết" }, { value: "SPEAK_ALOUD", label: "Trả lời nói" }]} ariaLabel="Kiểu trả lời mặc định" className="dropdown-field" /></label>
        </div>}
        {step === 1 && <div className="qf-components-step">
          <div className="qf-add-component"><label>Thành phần có sẵn<DropdownSelect value={componentType} onChange={(value) => setComponentType(value as AnswerComponentType)} options={ANSWER_COMPONENT_TYPES.filter((type) => compatibleWith(type, responseMode)).map((type) => ({ value: type, label: COMPONENT_LABELS[type] }))} ariaLabel="Thành phần có sẵn" className="dropdown-field" /></label><button type="button" className="secondary-button" onClick={() => { setComponents((current) => [...current, makeComponent(componentType)]); if (componentType === "RECORDING_RESPONSE") setResponseMode("SPEAK_ALOUD"); }}><Plus size={15} />Thêm thành phần</button></div>
          {components.length === 0 ? <div className="qf-inline-empty">Chọn các thành phần người làm bài sẽ dùng. Thứ tự ở đây cũng là thứ tự hiển thị trong preview.</div> : <ol className="qf-component-list">{components.map((component, index) => <li key={component.id} className="qf-component-editor">
            <div className="qf-component-toolbar"><span className="qf-component-index">{String(index + 1).padStart(2, "0")}</span><b>{COMPONENT_LABELS[component.type]}</b><div className="qf-component-actions"><button type="button" onClick={() => moveComponent(index, -1)} disabled={index === 0} aria-label={`Di chuyển ${component.label} lên`}><ArrowUp size={15} /></button><button type="button" onClick={() => moveComponent(index, 1)} disabled={index === components.length - 1} aria-label={`Di chuyển ${component.label} xuống`}><ArrowDown size={15} /></button><button type="button" onClick={() => setComponents((current) => current.filter((entry) => entry.id !== component.id))} aria-label={`Xóa ${component.label}`}><Trash2 size={15} /></button></div></div>
            <div className="qf-component-fields"><label>Tên hiển thị<input value={component.label} onChange={(event) => updateComponent(component.id, { label: event.target.value })} maxLength={100} /></label><label>Hướng dẫn<input value={component.instructions} onChange={(event) => updateComponent(component.id, { instructions: event.target.value })} maxLength={300} placeholder="Không bắt buộc" /></label><label className="qf-component-required"><input type="checkbox" checked={component.required} onChange={(event) => updateComponent(component.id, { required: event.target.checked })} />Bắt buộc</label>
              {(component.type === "RADIO_GROUP" || component.type === "CHECKBOX_GROUP" || component.type === "DROPDOWN") && <><label>Số lựa chọn tối thiểu<input type="number" min={1} max={50} value={component.minOptions ?? 2} onChange={(event) => updateComponent(component.id, { minOptions: Number(event.target.value) })} /></label><label>Số lựa chọn tối đa<input type="number" min={2} max={50} value={component.maxOptions ?? 6} onChange={(event) => updateComponent(component.id, { maxOptions: Number(event.target.value) })} /></label></>}
              {["TEXT_INPUT", "TEXTAREA", "RICH_TEXT", "SHORT_ANSWER", "ESSAY_EDITOR"].includes(component.type) && <><label>Số ký tự tối đa<input type="number" min={1} max={100000} value={component.maxCharacters ?? ""} onChange={(event) => updateComponent(component.id, { maxCharacters: event.target.value ? Number(event.target.value) : undefined })} /></label><label>Số từ tối thiểu<input type="number" min={0} max={10000} value={component.minWords ?? ""} onChange={(event) => updateComponent(component.id, { minWords: event.target.value ? Number(event.target.value) : undefined })} /></label><label>Số từ tối đa<input type="number" min={1} max={10000} value={component.maxWords ?? ""} onChange={(event) => updateComponent(component.id, { maxWords: event.target.value ? Number(event.target.value) : undefined })} /></label></>}
            </div>
          </li>)}</ol>}
        </div>}
        {step === 2 && <div className="qf-config-grid">
          <section className="qf-config-card"><div><h4>Hình ảnh</h4><p>Cho phép hoặc yêu cầu hình ảnh trong câu hỏi.</p></div><label className="qf-toggle"><input type="checkbox" checked={media.image.enabled} onChange={(event) => setMedia((current) => ({ ...current, image: { enabled: event.target.checked, required: event.target.checked && current.image.required } }))} />Cho phép hình ảnh</label><label className={`qf-toggle${!media.image.enabled ? " is-muted" : ""}`}><input type="checkbox" checked={media.image.required} disabled={!media.image.enabled} onChange={(event) => setMedia((current) => ({ ...current, image: { ...current.image, required: event.target.checked } }))} />Bắt buộc hình ảnh</label></section>
          <section className="qf-config-card"><div><h4>Audio</h4><p>Thiết lập phát audio và giới hạn nghe.</p></div><label className="qf-toggle"><input type="checkbox" checked={media.audio.enabled} onChange={(event) => setMedia((current) => ({ ...current, audio: { ...current.audio, enabled: event.target.checked, required: event.target.checked && current.audio.required } }))} />Cho phép audio</label><label className={`qf-toggle${!media.audio.enabled ? " is-muted" : ""}`}><input type="checkbox" checked={media.audio.required} disabled={!media.audio.enabled} onChange={(event) => setMedia((current) => ({ ...current, audio: { ...current.audio, required: event.target.checked } }))} />Bắt buộc audio</label><label className={`qf-field-inline${!media.audio.enabled ? " is-muted" : ""}`}>Số lần phát tối đa<input type="number" min={1} max={99} disabled={!media.audio.enabled} value={media.audio.replayLimit ?? ""} onChange={(event) => setMedia((current) => ({ ...current, audio: { ...current.audio, replayLimit: event.target.value ? Number(event.target.value) : null } }))} placeholder="Không giới hạn" /></label><label className={`qf-field-inline${!media.audio.enabled ? " is-muted" : ""}`}>Thời lượng audio (giây)<input type="number" min={1} max={3600} disabled={!media.audio.enabled} value={media.audio.timeLimitSeconds ?? ""} onChange={(event) => setMedia((current) => ({ ...current, audio: { ...current.audio, timeLimitSeconds: event.target.value ? Number(event.target.value) : null } }))} placeholder="Không giới hạn" /></label></section>
          <section className="qf-config-card"><div><h4>Ghi âm</h4><p>Dùng cho câu trả lời cần thu âm.</p></div><label className="qf-toggle"><input type="checkbox" checked={media.recordingRequired} onChange={(event) => { setMedia((current) => ({ ...current, recordingRequired: event.target.checked })); if (event.target.checked) { setResponseMode("SPEAK_ALOUD"); if (!components.some((component) => component.type === "RECORDING_RESPONSE")) setComponents((current) => [...current, makeComponent("RECORDING_RESPONSE")]); } }} />Yêu cầu ghi âm câu trả lời</label></section>
        </div>}
        {step === 3 && <div className="qf-config-grid qf-grading-grid">
          <section className="qf-config-card qf-full"><div><h4>Phương thức chấm điểm</h4><p>Chọn cách chấm phù hợp với dạng câu hỏi.</p></div><div className="qf-mode-cards">{([["AUTO", "Tự động", "Hệ thống đối chiếu và tính điểm"], ["MANUAL", "Thủ công", "Giảng viên đánh giá câu trả lời"], ["HYBRID", "Kết hợp", "Tự động trước, giảng viên rà soát"]] as const).map(([mode, title, detail]) => <label key={mode} className={`qf-mode-card${grading.mode === mode ? " is-selected" : ""}`}><input type="radio" name="grading-mode" checked={grading.mode === mode} onChange={() => setGrading((current) => ({ ...current, mode }))} /><span><b>{title}</b><small>{detail}</small></span></label>)}</div>
            {grading.mode !== "MANUAL" && <div className="qf-form-grid qf-grading-fields"><label>Phương thức tự động<DropdownSelect value={grading.automaticMethod ?? "EXACT_MATCH"} onChange={(value) => setGrading((current) => ({ ...current, automaticMethod: value as GradingConfiguration["automaticMethod"] }))} options={[{ value: "EXACT_MATCH", label: "Khớp chính xác" }, { value: "MULTIPLE_CORRECT", label: "Nhiều đáp án đúng" }, { value: "KEYWORD_MATCHING", label: "Đối chiếu từ khóa" }]} ariaLabel="Phương thức tự động" className="dropdown-field" /></label><label className="qf-choice qf-grading-check"><input type="checkbox" checked={grading.caseSensitive} onChange={(event) => setGrading((current) => ({ ...current, caseSensitive: event.target.checked }))} />Phân biệt chữ hoa/thường</label><label className="qf-choice qf-grading-check"><input type="checkbox" checked={grading.partialCredit} onChange={(event) => setGrading((current) => ({ ...current, partialCredit: event.target.checked }))} />Cho phép điểm thành phần</label></div>}
            {grading.mode !== "AUTO" && <div className="qf-rubric"><div><h4>Rubric chấm điểm</h4><button type="button" className="qf-link-button" onClick={() => setGrading((current) => ({ ...current, rubric: [...current.rubric, { criterion: "", points: 1 }] }))}><Plus size={14} />Thêm tiêu chí</button></div>{grading.rubric.map((criterion, index) => <div key={index} className="qf-rubric-row"><input aria-label={`Tiêu chí ${index + 1}`} value={criterion.criterion} onChange={(event) => setGrading((current) => ({ ...current, rubric: current.rubric.map((entry, row) => row === index ? { ...entry, criterion: event.target.value } : entry) }))} placeholder="Ví dụ: Từ vựng phù hợp" /><input aria-label={`Điểm tiêu chí ${index + 1}`} type="number" min={0} step="0.5" value={criterion.points} onChange={(event) => setGrading((current) => ({ ...current, rubric: current.rubric.map((entry, row) => row === index ? { ...entry, points: Number(event.target.value) } : entry) }))} /><button type="button" aria-label={`Xóa tiêu chí ${index + 1}`} onClick={() => setGrading((current) => ({ ...current, rubric: current.rubric.filter((_, row) => row !== index) }))}><Trash2 size={15} /></button></div>)}{grading.rubric.length === 0 && <small>Chưa có tiêu chí. Có thể thêm rubric để thống nhất cách chấm thủ công.</small>}</div>}
          </section>
        </div>}
        {step === 4 && <div className="qf-preview-layout"><div className="qf-preview-main"><div className="qf-preview-caption"><span><Eye size={15} /> GIAO DIỆN NGƯỜI LÀM BÀI</span><span className="qf-preview-status">Bản xem trước</span></div><div className="qf-preview-question"><div className="qf-preview-meta"><span>{selectedGroup?.label ?? "Nhóm câu hỏi"}</span><span>{SKILL_LABELS[primarySkill]}{secondarySkills.length ? ` · ${secondarySkills.map((skill) => SKILL_LABELS[skill]).join(" · ")}` : ""}</span></div><h4>{label || "Tên dạng câu hỏi"}</h4><p>{description || "Nội dung câu hỏi mẫu sẽ hiển thị tại đây."}</p>{components.map((component, index) => <PreviewComponent key={component.id} component={component} index={index} />)}{components.length === 0 && <div className="qf-inline-empty">Chưa có thành phần để xem trước.</div>}</div></div><aside className="qf-preview-summary"><h4>Cấu hình</h4><dl><div><dt>Mã</dt><dd>{normalizedCode || "—"}</dd></div><div><dt>Kỹ năng chính</dt><dd>{SKILL_LABELS[primarySkill]}</dd></div><div><dt>Kỹ năng phụ</dt><dd>{secondarySkills.map((skill) => SKILL_LABELS[skill]).join(", ") || "Không có"}</dd></div><div><dt>Trả lời</dt><dd>{components.length} thành phần</dd></div><div><dt>Media</dt><dd>{[media.image.enabled && "Hình ảnh", media.audio.enabled && "Audio", media.recordingRequired && "Ghi âm"].filter(Boolean).join(", ") || "Không yêu cầu"}</dd></div><div><dt>Chấm điểm</dt><dd>{grading.mode === "AUTO" ? "Tự động" : grading.mode === "HYBRID" ? "Kết hợp" : "Thủ công"}</dd></div></dl><p className="qf-preview-note">Lưu nháp để tiếp tục cấu hình sau, hoặc xuất bản để dùng trong Question Bank và Template.</p></aside></div>}
      </div>
      <footer className="qf-builder-footer">{previewOnly ? <button type="button" className="secondary-button" onClick={onCancel}>Đóng</button> : <><button type="button" className="secondary-button" onClick={step ? () => { setValidation(""); setStep((current) => Math.max(0, current - 1)); } : onCancel}>{step ? <><ArrowLeft size={15} />Quay lại</> : "Hủy"}</button><div>{step < STEPS.length - 1 ? <button type="button" className="primary-button" onClick={nextStep}>Tiếp tục<ArrowRight size={15} /></button> : <><button type="button" className="secondary-button" disabled={saving} onClick={() => save("DRAFT")}><Save size={15} />Lưu nháp</button><button type="button" className="primary-button" disabled={saving} onClick={() => save("ACTIVE")}><Check size={15} />{saving ? "Đang lưu…" : "Xuất bản"}</button></>}</div></>}</footer>
    </section>
  </div>;
}
