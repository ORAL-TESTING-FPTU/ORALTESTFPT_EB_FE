"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, Check, ChevronLeft, ChevronRight, Copy, Eye, FileQuestion, LoaderCircle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import { apiFetch } from "@/lib/api";
import styles from "../question-management/QuestionManagement.module.css";

type Status = "ACTIVE" | "DRAFT" | "DISABLED";
type Scope = "GLOBAL" | "SUBJECT";
type Subject = { id: number; code: string; name: string; isActive?: boolean };
type Field = { key: string; label: string; type: string; required: boolean; displayOrder?: number; enabled?: boolean; defaultValue?: unknown; default_value?: unknown; validation?: Record<string, unknown> };
type FieldOverride = { key: string; enabled: boolean; required?: boolean; defaultValue?: unknown; validation?: Record<string, unknown>; displayOrder?: number };
type RuntimeType = { id: number; code: string; name: string; description: string; status: Status; runtimeSupported: boolean; implementationKey: string | null; definition: { fields?: Field[]; response?: { modes?: string[] }; behavior?: Record<string, boolean>; grading?: { strategy?: string; strategies?: string[] } } };
type Definition = { fields: FieldOverride[]; response: { mode: string; responsePerPrompt?: boolean; segments?: string; preparationTimeSec?: number; responseTimeSec?: number; recordingAttempts?: number; recordingDurationSec?: number; allowRetake?: boolean }; behavior: Record<string, unknown>; grading: { strategy: string; maxPoints: number; partialCredit: boolean; criteria?: unknown[] } };
type Config = { id: number; scope: Scope; subjectId: number | null; subjectIds: number[]; subjects?: Subject[]; questionTypeId: number; code: string; name: string; description: string | null; status: Status; currentVersion?: number; version: number; usageCount?: number; questionType: RuntimeType; definition: Definition };
type RawConfig = Omit<Config, "version" | "definition"> & { version?: number | { version: number; definition: Definition }; definition?: Definition; versions?: Array<{ version: number; definition: Definition }> };
type Draft = { id: number | null; scope: Scope; subjectIds: number[]; questionTypeId: number; code: string; name: string; description: string; fields: Field[]; responseMode: string; behavior: Record<string, unknown>; gradingStrategy: string; maxPoints: string; partialCredit: boolean; status: Status };
type List<T> = T[] | { data: T[] };
const statusLabel: Record<Status, string> = { ACTIVE: "Đang hoạt động", DRAFT: "Bản nháp", DISABLED: "Đã tắt" };
const responseLabel: Record<string, string> = { AUDIO_RESPONSE: "Ghi âm câu trả lời", READ_ALOUD: "Đọc thành tiếng", LISTEN_AND_REPEAT: "Nghe và nhắc lại", MULTIPLE_RESPONSE_SEGMENTS: "Nhiều phần trả lời", SEQUENTIAL_RESPONSE: "Trả lời theo thứ tự", TEXT_RESPONSE: "Trả lời bằng văn bản", OBJECTIVE_RESPONSE: "Chọn đáp án" };
const behaviorLabel: Record<string, string> = { preparationTime: "Thời gian chuẩn bị (giây)", responseTime: "Thời gian trả lời (giây)", recordingAttempts: "Số lần ghi âm tối đa", recordingDuration: "Thời lượng ghi âm tối đa (giây)", responsePerPrompt: "Trả lời theo từng câu hỏi", promptSequence: "Thực hiện theo thứ tự", allowRetake: "Cho phép ghi lại" };
const behaviorValueKeys: Record<string, string> = { preparationTime: "preparationTimeSec", responseTime: "responseTimeSec", recordingAttempts: "recordingAttemptsLimit", recordingDuration: "recordingDurationSec" };
const typeFieldLabel: Record<string, string> = { TEXT: "Văn bản ngắn", TEXTAREA: "Văn bản dài", RICH_TEXT: "Văn bản định dạng", NUMBER: "Số", IMAGE: "Hình ảnh", AUDIO: "Âm thanh", VIDEO: "Video", SELECT: "Danh sách chọn", BOOLEAN: "Đúng / sai", REPEATABLE_GROUP: "Nhóm lặp", GROUP: "Nhóm trường" };
const steps = ["Thông tin & phạm vi", "Trường nội dung", "Trả lời & chấm điểm", "Xem trước"];
const listRows = <T,>(result: List<T>): T[] => Array.isArray(result) ? result : result.data;
function normalize(raw: RawConfig): Config {
  const version = typeof raw.version === "object" ? raw.version : raw.versions?.[0];
  return { ...raw, version: typeof raw.version === "number" ? raw.version : version?.version ?? raw.currentVersion ?? 1, definition: version?.definition ?? raw.definition ?? { fields: [], response: { mode: "" }, behavior: {}, grading: { strategy: "MANUAL_RUBRIC", maxPoints: 1, partialCredit: false } } } as Config;
}
function blankDraft(type?: RuntimeType): Draft {
  return { id: null, scope: "GLOBAL", subjectIds: [], questionTypeId: type?.id ?? 0, code: type ? `${type.code}_CONFIG` : "", name: type?.name ?? "", description: "", fields: (type?.definition.fields ?? []).map((field, index) => ({ ...field, enabled: true, displayOrder: index + 1 })), responseMode: type?.definition.response?.modes?.[0] ?? "", behavior: {}, gradingStrategy: type?.definition.grading?.strategy ?? "MANUAL_RUBRIC", maxPoints: "1", partialCredit: false, status: "DRAFT" };
}
function fromConfig(config: Config): Draft {
  const overrides = new Map((config.definition.fields ?? []).map((field) => [field.key, field]));
  const fields = (config.questionType.definition.fields ?? []).map((field, index) => ({ ...field, ...(overrides.get(field.key) ?? {}), enabled: overrides.get(field.key)?.enabled ?? true, displayOrder: overrides.get(field.key)?.displayOrder ?? index + 1 }));
  return { id: config.id, scope: config.scope ?? (config.subjectId ? "SUBJECT" : "GLOBAL"), subjectIds: config.subjectIds?.length ? config.subjectIds : config.subjectId ? [config.subjectId] : [], questionTypeId: config.questionTypeId, code: config.code, name: config.name, description: config.description ?? "", fields, responseMode: config.definition.response?.mode ?? "", behavior: config.definition.behavior ?? {}, gradingStrategy: config.definition.grading?.strategy ?? "MANUAL_RUBRIC", maxPoints: String(config.definition.grading?.maxPoints ?? 1), partialCredit: Boolean(config.definition.grading?.partialCredit), status: config.status };
}

export default function QuestionConfigurationsPage() {
  return <WorkspacePageFrame active="question-configurations" title="Dạng câu hỏi" scope="system" requireAdmin allowManager>{() => <ConfigurationWorkspace />}</WorkspacePageFrame>;
}

function ConfigurationWorkspace() {
  const [configs, setConfigs] = useState<Config[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [types, setTypes] = useState<RuntimeType[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft());
  const [step, setStep] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [configResult, subjectResult, typeResult] = await Promise.all([
        apiFetch<List<RawConfig>>("/api/v1/question-configurations?includeInactive=true"),
        apiFetch<List<Subject>>("/api/v1/subjects"),
        apiFetch<{ data: RuntimeType[] }>("/api/v1/question-type-catalog?limit=100&includeInactive=true"),
      ]);
      setConfigs(listRows(configResult).map(normalize));
      setSubjects(listRows(subjectResult).filter((subject) => subject.isActive !== false));
      setTypes(typeResult.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được dữ liệu dạng câu hỏi."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const usableTypes = useMemo(() => types.filter((type) => type.status === "ACTIVE" && type.runtimeSupported && type.implementationKey), [types]);
  const visible = useMemo(() => configs.filter((config) => (!query.trim() || `${config.name} ${config.code} ${config.questionType.name}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) && (!statusFilter || config.status === statusFilter)), [configs, query, statusFilter]);
  const selectedType = usableTypes.find((type) => type.id === draft.questionTypeId) ?? types.find((type) => type.id === draft.questionTypeId);
  const supportedBehaviors = Object.entries(selectedType?.definition.behavior ?? {}).filter(([, supported]) => supported).map(([key]) => key);
  const gradingStrategies = selectedType?.definition.grading?.strategies ?? [selectedType?.definition.grading?.strategy ?? "MANUAL_RUBRIC"];
  function startNew(source?: Config) {
    const type = source ? usableTypes.find((item) => item.id === source.questionTypeId) : usableTypes[0];
    const next = source ? { ...fromConfig(source), id: null, code: `${source.code}_COPY`, name: `${source.name} (bản sao)`, status: "DRAFT" as const } : blankDraft(type);
    setDraft(next); setStep(0); setPreviewOnly(false); setEditing(true); setError("");
  }
  function startEdit(config: Config, preview = false) { setDraft(fromConfig(config)); setStep(preview ? 3 : 0); setPreviewOnly(preview); setEditing(true); setError(""); }
  function changeType(id: number) { const type = usableTypes.find((item) => item.id === id); setDraft({ ...blankDraft(type), scope: draft.scope, subjectIds: draft.subjectIds, status: draft.status }); }
  const makeDefinition = (): Definition => ({
    fields: draft.fields.map((field, index) => ({ key: field.key, enabled: field.enabled !== false, required: Boolean(field.required), defaultValue: field.defaultValue ?? field.default_value, validation: field.validation, displayOrder: index + 1 })),
    response: { mode: draft.responseMode, responsePerPrompt: Boolean(draft.behavior.responsePerPrompt), segments: Boolean(draft.behavior.responsePerPrompt) ? "PER_PROMPT" : "SINGLE", preparationTimeSec: typeof draft.behavior.preparationTimeSec === "number" ? draft.behavior.preparationTimeSec : undefined, responseTimeSec: typeof draft.behavior.responseTimeSec === "number" ? draft.behavior.responseTimeSec : undefined, recordingAttempts: typeof draft.behavior.recordingAttemptsLimit === "number" ? draft.behavior.recordingAttemptsLimit : undefined, allowRetake: typeof draft.behavior.allowRetake === "boolean" ? draft.behavior.allowRetake : undefined },
    behavior: { ...Object.fromEntries(supportedBehaviors.map((key) => [key, behaviorValueKeys[key] ? Number(draft.behavior[behaviorValueKeys[key]] ?? 0) > 0 : Boolean(draft.behavior[key])])), ...(typeof draft.behavior.preparationTimeSec === "number" ? { preparationTimeSec: draft.behavior.preparationTimeSec } : {}), ...(typeof draft.behavior.responseTimeSec === "number" ? { responseTimeSec: draft.behavior.responseTimeSec } : {}), ...(typeof draft.behavior.recordingAttemptsLimit === "number" ? { recordingAttemptsLimit: draft.behavior.recordingAttemptsLimit } : {}), ...(typeof draft.behavior.recordingDurationSec === "number" ? { recordingDurationSec: draft.behavior.recordingDurationSec } : {}) },
    grading: { strategy: draft.gradingStrategy, maxPoints: Number(draft.maxPoints || 0), partialCredit: draft.partialCredit },
  });
  function validate(currentStep: number) {
    if (currentStep === 0) {
      if (!draft.name.trim() || !draft.code.trim()) return "Nhập tên và mã cấu hình.";
      if (!selectedType || selectedType.status !== "ACTIVE" || !selectedType.runtimeSupported) return "Chọn loại câu hỏi đang hoạt động và được hỗ trợ.";
      if (draft.scope === "SUBJECT" && !draft.subjectIds.length) return "Chọn ít nhất một môn cho dạng câu hỏi riêng.";
    }
    if (currentStep === 1 && !draft.fields.some((field) => field.enabled !== false)) return "Bật ít nhất một trường nội dung.";
    if (currentStep === 2 && (!draft.responseMode || !draft.gradingStrategy || Number(draft.maxPoints) <= 0)) return "Kiểm tra cách trả lời và điểm tối đa.";
    return "";
  }
  function moveStep(next: number) { const issue = validate(step); if (next > step && issue) { setError(issue); return; } setError(""); setStep(Math.max(0, Math.min(3, next))); }
  async function save(event?: FormEvent, status: Status = "ACTIVE") {
    event?.preventDefault();
    for (let index = 0; index < 3; index++) { const issue = validate(index); if (issue) { setStep(index); setError(issue); return; } }
    if (!selectedType) return;
    setSaving(true); setError("");
    const payload = { scope: draft.scope, subjectIds: draft.scope === "SUBJECT" ? draft.subjectIds : [], questionTypeId: selectedType.id, code: draft.code.trim().toUpperCase().replace(/\s+/g, "_"), name: draft.name.trim(), description: draft.description.trim() || null, status, definition: makeDefinition() };
    try {
      if (draft.id) await apiFetch(`/api/v1/question-configurations/${draft.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/question-configurations", { method: "POST", body: JSON.stringify(payload) });
      setEditing(false); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được dạng câu hỏi."); }
    finally { setSaving(false); }
  }
  async function toggle(config: Config) {
    const status: Status = config.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    if (status === "DISABLED" && (config.usageCount ?? 0) && !window.confirm(`Dạng câu hỏi đang được dùng ${config.usageCount} lần. Tắt sẽ không ảnh hưởng câu hỏi cũ. Tiếp tục?`)) return;
    try { await apiFetch(`/api/v1/question-configurations/${config.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không cập nhật được trạng thái."); }
  }
  async function remove(config: Config) {
    if ((config.usageCount ?? 0) || !window.confirm(`Xóa dạng câu hỏi “${config.name}”?`)) return;
    try { await apiFetch(`/api/v1/question-configurations/${config.id}`, { method: "DELETE" }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không xóa được dạng câu hỏi."); }
  }
  function toggleSubject(id: number, checked: boolean) { setDraft((current) => ({ ...current, subjectIds: checked ? [...new Set([...current.subjectIds, id])] : current.subjectIds.filter((item) => item !== id) })); }

  if (editing) return <div className={`${styles.page} ${styles.widePage}`}>
    <header className={styles.heading}><div><div className={styles.eyebrow}><span className={styles.dot}/>QUẢN LÝ TOÀN HỆ THỐNG / DẠNG CÂU HỎI</div><h1>{previewOnly ? "Xem trước dạng câu hỏi" : draft.id ? "Chỉnh sửa dạng câu hỏi" : "Tạo dạng câu hỏi"}</h1><p>{selectedType?.name ?? "Chưa chọn loại câu hỏi"} · {draft.scope === "GLOBAL" ? "Dùng chung cho tất cả môn" : "Chỉ dùng trong môn được chọn"}</p></div><button type="button" className="secondary-button" onClick={() => { setEditing(false); setError(""); }}><ChevronLeft size={14}/> Danh sách</button></header>
    <div className={styles.stepper}>{steps.map((label, index) => <button type="button" key={label} className={`${styles.step} ${step === index ? styles.stepCurrent : index < step ? styles.stepDone : ""}`} onClick={() => index <= step && setStep(index)}>{index + 1}. {label}</button>)}</div>
    {error && <div className={styles.error} role="alert">{error}</div>}
    <section className="panel" style={{ padding: 20, border: "1px solid #e0eae5", background: "#fff", borderRadius: 11 }}>
      {!previewOnly && step === 0 && <div className={styles.form}>
        <div className={styles.field}><label>Tên dạng câu hỏi</label><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ví dụ: Reading Multiple Choice"/></div>
        <div className={styles.field}><label>Mã</label><input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.replace(/[^a-zA-Z0-9_ -]/g, "") })} placeholder="READING_MC"/></div>
        <div className={styles.field}><label>Loại câu hỏi</label><DropdownSelect ariaLabel={"Lo\u1ea1i c\u00e2u h\u1ecfi"} value={draft.questionTypeId ? String(draft.questionTypeId) : ""} disabled={Boolean(draft.id)} placeholder={"Ch\u1ecdn lo\u1ea1i c\u00e2u h\u1ecfi"} onChange={(value) => changeType(Number(value))} options={usableTypes.map((type) => ({ value: String(type.id), label: type.name + " \u00b7 " + type.code }))}/></div>
        <div className={styles.field}><label>Phạm vi sử dụng</label><DropdownSelect className="dropdown-field" ariaLabel={"Ph\u1ea1m vi s\u1eed d\u1ee5ng"} value={draft.scope} onChange={(value) => setDraft({ ...draft, scope: value as Scope, subjectIds: value === "GLOBAL" ? [] : draft.subjectIds })} options={[{ value: "GLOBAL", label: "Chung \u2014 t\u1ea5t c\u1ea3 m\u00f4n h\u1ecdc" }, { value: "SUBJECT", label: "Ri\u00eang \u2014 ch\u1ecdn m\u00f4n h\u1ecdc" }]}/></div>
        {draft.scope === "SUBJECT" && <div className={`${styles.field} ${styles.full}`}><label>Môn học được sử dụng</label><div className={styles.tagPicker}>{subjects.map((subject) => <label className={`${styles.tagChoice} ${draft.subjectIds.includes(subject.id) ? styles.tagChoiceSelected : ""}`} key={subject.id}><input type="checkbox" checked={draft.subjectIds.includes(subject.id)} onChange={(event) => toggleSubject(subject.id, event.target.checked)}/>{subject.code} · {subject.name}</label>)}</div></div>}
        <div className={`${styles.field} ${styles.full}`}><label>Mô tả</label><textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Mục đích sử dụng dạng câu hỏi"/></div>
      </div>}
      {!previewOnly && step === 1 && <><p className={styles.sectionTitle}>Các trường do loại câu hỏi hỗ trợ</p><div className={styles.fieldsBox}><div className={styles.fieldRow}><span>Trường</span><span>Kiểu dữ liệu</span><span>Bắt buộc</span><span>Hiển thị</span></div>{draft.fields.map((field, index) => <div className={styles.fieldRow} key={field.key}><span><strong>{field.label}</strong><small className={styles.sub}>{field.key}</small></span><span>{typeFieldLabel[field.type] ?? field.type}</span><label className={styles.toggle}><input type="checkbox" checked={Boolean(field.required)} disabled={field.enabled === false} onChange={(event) => setDraft((current) => ({ ...current, fields: current.fields.map((item, at) => at === index ? { ...item, required: event.target.checked } : item) }))}/> Bắt buộc</label><label className={styles.toggle}><input type="checkbox" checked={field.enabled !== false} onChange={(event) => setDraft((current) => ({ ...current, fields: current.fields.map((item, at) => at === index ? { ...item, enabled: event.target.checked } : item) }))}/> Bật</label></div>)}</div><p className={styles.sub}>Trường được lấy từ Schema của loại câu hỏi; cấu hình này chỉ bật/tắt và điều chỉnh tính bắt buộc.</p></>}
      {!previewOnly && step === 2 && <div className={styles.form}>
        <div className={styles.field}><label>Cách thí sinh trả lời</label><DropdownSelect ariaLabel={"C\u00e1ch th\u00ed sinh tr\u1ea3 l\u1eddi"} value={draft.responseMode} onChange={(value) => setDraft({ ...draft, responseMode: value })} options={(selectedType?.definition.response?.modes ?? []).map((mode) => ({ value: mode, label: responseLabel[mode] ?? mode }))}/></div>
        <div className={styles.field}><label>Phương thức chấm điểm</label><DropdownSelect ariaLabel={"Ph\u01b0\u01a1ng th\u1ee9c ch\u1ea5m \u0111i\u1ec3m"} value={draft.gradingStrategy} onChange={(value) => setDraft({ ...draft, gradingStrategy: value })} options={gradingStrategies.map((strategy) => ({ value: strategy, label: strategy }))}/></div>
        <div className={styles.field}><label>Điểm tối đa</label><input type="number" min="0.1" step="0.1" value={draft.maxPoints} onChange={(event) => setDraft({ ...draft, maxPoints: event.target.value })}/></div>
        <label className={`${styles.toggle} ${styles.full}`}><input type="checkbox" checked={draft.partialCredit} onChange={(event) => setDraft({ ...draft, partialCredit: event.target.checked })}/> Cho phép điểm thành phần</label>
        {supportedBehaviors.map((key) => <div className={styles.field} key={key}><label>{behaviorLabel[key] ?? key}</label>{behaviorValueKeys[key] ? <input type="number" min="0" value={String(draft.behavior[behaviorValueKeys[key]] ?? 0)} onChange={(event) => setDraft({ ...draft, behavior: { ...draft.behavior, [behaviorValueKeys[key]]: Number(event.target.value) } })}/>: <DropdownSelect ariaLabel={behaviorLabel[key] ?? key} value={String(draft.behavior[key] ?? Boolean(selectedType?.definition.behavior?.[key]))} onChange={(value) => setDraft({ ...draft, behavior: { ...draft.behavior, [key]: value === "true" } })} options={[{ value: "true", label: "C\u00f3" }, { value: "false", label: "Kh\u00f4ng" }]}/>}</div>)}
      </div>}
      {(previewOnly || step === 3) && <div className={styles.preview}><h3>{draft.name || "Tên dạng câu hỏi"}</h3><p>{selectedType?.name} · {draft.code || "Mã"} · {draft.scope === "GLOBAL" ? "Dùng chung" : subjects.filter((subject) => draft.subjectIds.includes(subject.id)).map((subject) => subject.code).join(", ")}</p><div className={styles.previewCard}><div><strong>Nội dung</strong>{draft.fields.filter((field) => field.enabled !== false).map((field) => <div key={field.key} style={{ marginTop: 8 }}><label style={{ display: "block", marginBottom: 4 }}>{field.label}{field.required ? " *" : ""}</label><input disabled placeholder={typeFieldLabel[field.type] ?? field.type} style={{ width: "100%", height: 32, border: "1px solid #e0eae5", borderRadius: 6, padding: 7 }}/></div>)}</div><div><strong>Trả lời</strong><p>{responseLabel[draft.responseMode] ?? draft.responseMode}</p></div><div><strong>Chấm điểm</strong><p>{draft.gradingStrategy} · tối đa {draft.maxPoints} điểm{draft.partialCredit ? " · có điểm thành phần" : ""}</p></div></div></div>}
      <div className={styles.formActions}>{previewOnly ? <button className={styles.secondary} type="button" onClick={() => setPreviewOnly(false)}><Pencil size={14}/> Chỉnh cấu hình</button> : <><button className={styles.secondary} type="button" onClick={() => moveStep(step - 1)} disabled={step === 0}><ChevronLeft size={14}/> Trước</button>{step < 3 && <button className={styles.primary} type="button" onClick={() => step === 2 ? (validate(2) ? setError(validate(2)) : (setError(""), setStep(3))) : moveStep(step + 1)}>{step === 2 ? <><Eye size={14}/> Xem trước</> : <>Tiếp theo <ChevronRight size={14}/></>}</button>}{step === 3 && <><button className={styles.secondary} type="button" disabled={saving} onClick={() => void save(undefined, "DRAFT")}>Lưu bản nháp</button><button className={styles.primary} type="button" disabled={saving} onClick={() => void save(undefined, "ACTIVE")}>{saving ? <LoaderCircle className="spin" size={14}/> : <Check size={14}/>} Lưu và kích hoạt</button></>}</>}</div>
    </section>
  </div>;

  return <div className={`${styles.page} ${styles.widePage}`}>
    <header className={styles.heading}><div><div className={styles.eyebrow}><span className={styles.dot}/>QUẢN LÝ TOÀN HỆ THỐNG</div><h1>Dạng câu hỏi</h1><p>Chọn phạm vi dùng chung cho mọi môn hoặc giới hạn dạng câu hỏi theo từng môn học.</p></div><button className="primary-button" type="button" disabled={!usableTypes.length} onClick={() => startNew()}><Plus size={15}/> Tạo dạng câu hỏi</button></header>
    <div className={styles.toolbar}><label className={styles.search}><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên, mã hoặc loại câu hỏi..."/></label><DropdownSelect className={styles.select} ariaLabel={"L\u1ecdc tr\u1ea1ng th\u00e1i"} value={statusFilter} onChange={setStatusFilter} options={[{ value: "", label: "M\u1ecdi tr\u1ea1ng th\u00e1i" }, { value: "ACTIVE", label: "\u0110ang ho\u1ea1t \u0111\u1ed9ng" }, { value: "DRAFT", label: "B\u1ea3n nh\u00e1p" }, { value: "DISABLED", label: "\u0110\u00e3 t\u1eaft" }]}/><span className={styles.filterNote}>{visible.length} dạng câu hỏi · {usableTypes.length} loại được hỗ trợ</span></div>
    {error && <div className={styles.error} role="alert">{error}</div>}
    {loading ? <div className={styles.loading}><LoaderCircle className="spin" size={19}/> Đang tải danh sách...</div> : visible.length === 0 ? <div className={styles.empty}><FileQuestion size={25}/><strong>{configs.length ? "Không tìm thấy dạng câu hỏi phù hợp" : "Chưa có dạng câu hỏi"}</strong><p>Tạo cấu hình và chọn phạm vi dùng chung hoặc các môn được phép sử dụng.</p>{!configs.length && usableTypes.length > 0 && <button className="primary-button" type="button" onClick={() => startNew()}><Plus size={14}/> Tạo dạng câu hỏi đầu tiên</button>}</div> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Dạng câu hỏi</th><th>Phạm vi</th><th>Loại câu hỏi</th><th>Trả lời</th><th>Phiên bản</th><th>Đang dùng</th><th>Trạng thái</th><th style={{ textAlign: "right" }}>Thao tác</th></tr></thead><tbody>{visible.map((config) => { const assigned = config.subjects?.length ? config.subjects : config.subjectId ? subjects.filter((subject) => subject.id === config.subjectId) : []; return <tr key={config.id}><td><span className={styles.mainName}>{config.name}</span><code className={styles.code}>{config.code}</code><span className={styles.sub}>{config.description || "Chưa có mô tả"}</span></td><td><span className={styles.chip}>{config.scope === "GLOBAL" ? "Dùng chung · mọi môn" : `Riêng · ${assigned.map((subject) => subject.code).join(", ") || "Chưa gán môn"}`}</span></td><td><span className={styles.mainName}>{config.questionType?.name ?? `Loại #${config.questionTypeId}`}</span></td><td><span className={styles.chip}>{responseLabel[config.definition?.response?.mode] ?? config.definition?.response?.mode ?? "—"}</span></td><td><span className={styles.chip}>v{config.version}</span></td><td><span className={styles.chip}>{config.usageCount ?? 0}</span></td><td><span className={`${styles.status} ${config.status === "DISABLED" ? styles.inactive : config.status === "DRAFT" ? styles.draft : ""}`}>{statusLabel[config.status]}</span></td><td><div className={styles.actions}><button type="button" title="Xem trước" aria-label={`Xem trước ${config.name}`} onClick={() => startEdit(config, true)}><Eye size={14}/></button><button type="button" title="Chỉnh sửa" aria-label={`Chỉnh sửa ${config.name}`} onClick={() => startEdit(config)}><Pencil size={14}/></button><button type="button" title="Nhân bản" aria-label={`Nhân bản ${config.name}`} onClick={() => startNew(config)}><Copy size={14}/></button><button type="button" title={config.status === "ACTIVE" ? "Tắt" : "Kích hoạt"} aria-label={`Đổi trạng thái ${config.name}`} onClick={() => void toggle(config)}><Archive size={14}/></button><button className={styles.danger} type="button" disabled={(config.usageCount ?? 0) > 0} title={(config.usageCount ?? 0) ? "Đang được sử dụng" : "Xóa"} aria-label={`Xóa ${config.name}`} onClick={() => void remove(config)}><Trash2 size={14}/></button></div></td></tr>; })}</tbody></table></div>}
    <footer className={styles.footer}><span>Hiển thị {visible.length} / {configs.length} dạng câu hỏi</span><span>{configs.filter((config) => config.scope === "GLOBAL").length} dùng chung · {configs.filter((config) => config.scope === "SUBJECT").length} riêng theo môn</span></footer>
  </div>;
}
