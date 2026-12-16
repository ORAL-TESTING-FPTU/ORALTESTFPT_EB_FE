"use client";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, ChevronLeft, ChevronRight, FileQuestion, LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import Portal from "@/components/exam/Portal";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DynamicAuthoringFields, { defaultAuthoringData } from "@/components/question-bank/DynamicAuthoringFields";
import { apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import type { QuestionFormatGroup, QuestionSkill } from "@/lib/question-formats";
import { createSpeakingConfiguration, validateQuestionAuthoringFields, validateSpeakingConfiguration, type QuestionTypeDefinition, type SpeakingPrompt, type SpeakingQuestionConfiguration } from "@/lib/question-engine";
import type { Difficulty, ItemType, SkillTag } from "@/lib/questions";
import styles from "./IndependentQuestionBank.module.css";

type BankQuestion = {
  id: number; questionFormatCode: string; questionFormatVersion: number; questionFormatSnapshot: { label?: string; engineDefinition?: QuestionTypeDefinition };
  questionConfiguration?: SpeakingQuestionConfiguration | null;
  prompts?: SpeakingPrompt[];
  skillTag: SkillTag; status: "ACTIVE" | "INACTIVE"; promptText: string | null;
  data: { question: { type: ItemType; skillTag: SkillTag; responseMode: "WRITE" | "SPEAK_ALOUD"; promptText: string | null; imageUrl?: string | null; audioUrl?: string | null; maxPoints: number | string; difficulty: Difficulty | null; unitId?: number | null; componentData?: Record<string, string> | null; authoringData?: Record<string, unknown> | null; questionConfiguration?: SpeakingQuestionConfiguration | null }; answerKeys: Array<{ fullMarkAnswer: string; acceptedVariants?: string[]; partialAnswer?: string | null; partialPoints?: number | string | null; notes?: string | null }>; hostStimulus?: { audioUrl?: string | null; [key: string]: unknown } | null; stimuli?: Array<{ audioUrl?: string | null; [key: string]: unknown }>; scoringRule?: Record<string, unknown> | null };
};
type BankResponse = { data: BankQuestion[]; total: number; page: number; limit: number };
type Unit = { id: number; unitNo: number; unitName: string };
type AudioAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type ImageAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type Editor = BankQuestion | "new" | null;
const types: Array<{ value: ItemType; label: string }> = [{ value: "QUESTION", label: "Câu hỏi" }, { value: "BLANK", label: "Điền từ" }, { value: "WRITING", label: "Bài viết" }, { value: "REPRODUCTION", label: "Tái hiện" }, { value: "ROLE_PLAY", label: "Đóng vai" }, { value: "FOLLOW_UP", label: "Phỏng vấn" }];
const skills: Array<{ value: SkillTag; label: string }> = [{ value: "READING", label: "Đọc" }, { value: "LISTENING", label: "Nghe" }, { value: "WRITING", label: "Viết" }, { value: "SPEAKING", label: "Nói" }, { value: "VOCABULARY", label: "Từ vựng" }, { value: "GRAMMAR", label: "Ngữ pháp" }, { value: "INTEGRATED", label: "Tích hợp" }];
const filterSkills = skills.filter((item) => ["READING", "LISTENING", "WRITING", "SPEAKING"].includes(item.value));
const difficulty = [{ value: "EASY", label: "Dễ" }, { value: "AVERAGE", label: "Trung bình" }, { value: "CHALLENGING", label: "Nâng cao" }];
const errText = (error: unknown) => error instanceof Error ? error.message : "Không thể kết nối với API.";
function firstAuthoringText(fields: QuestionTypeDefinition["authoringFields"], value: Record<string, unknown>): string {
  for (const field of [...(fields ?? [])].sort((a,b)=>a.displayOrder-b.displayOrder)) {
    const current=value[field.key];
    if (["TEXT","TEXTAREA","RICH_TEXT"].includes(field.type) && typeof current === "string" && current.trim()) return current.trim();
    if (field.type === "GROUP" && current && typeof current === "object" && !Array.isArray(current)) { const nested=firstAuthoringText(field.children,current as Record<string,unknown>); if(nested)return nested; }
  }
  return "";
}
function authoringPromptRows(fields: QuestionTypeDefinition["authoringFields"], value: Record<string, unknown>): SpeakingPrompt[] {
  const repeatable=(fields??[]).find((field)=>field.type==="REPEATABLE_GROUP"&&/(prompt|question|dialogue|turn|lượt)/i.test(`${field.key} ${field.label}`));
  const rows=repeatable?value[repeatable.key]:null;
  if(!Array.isArray(rows))return [];
  return rows.map((row,index)=>({orderNo:index+1,promptText:row&&typeof row==="object"&&!Array.isArray(row)?firstAuthoringText(repeatable?.children,row as Record<string,unknown>)||`Lượt ${index+1}`:`Lượt ${index+1}`}));
}
function authoringPromptStimuli(fields: QuestionTypeDefinition["authoringFields"], value: Record<string, unknown>) {
  const group = (fields ?? []).find((field) => field.type === "REPEATABLE_GROUP" && /(prompt|question|dialogue|turn|lượt)/i.test(`${field.key} ${field.label}`));
  const rows = group ? value[group.key] : null;
  if (!group || !Array.isArray(rows)) return [];
  return rows.flatMap((row, index) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return [];
    return (group.children ?? []).flatMap((field) => {
      const url = (row as Record<string, unknown>)[field.key];
      if (typeof url !== "string" || !url.trim() || !["AUDIO", "IMAGE", "VIDEO"].includes(field.type)) return [];
      return [{ type: field.type, title: `dynamic-authoring:${group.key}:${index + 1}:${field.key}`, content: null, ...(field.type === "AUDIO" ? { audioUrl: url.trim() } : {}), ...(field.type === "IMAGE" ? { imageUrl: url.trim() } : {}), ...(field.type === "VIDEO" ? { videoUrl: url.trim() } : {}) }];
    });
  });
}

function BankPageContent() {
  const { current } = useSubjectWorkspace();
  const [catalog, setCatalog] = useState<QuestionFormatGroup[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>([]);
  const [rows, setRows] = useState<BankQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("");
  const [skill, setSkill] = useState("");
  const [groupCode, setGroupCode] = useState("");
  const [status, setStatus] = useState("");
  const [editor, setEditor] = useState<Editor>(null);
  const [formatCode, setFormatCode] = useState("");
  const [questionTypes, setQuestionTypes] = useState<QuestionTypeDefinition[]>([]);
  const [editingType, setEditingType] = useState<QuestionTypeDefinition | null>(null);
  const [authoringData, setAuthoringData] = useState<Record<string, unknown>>({});
  const [questionConfiguration, setQuestionConfiguration] = useState<SpeakingQuestionConfiguration | null>(null);
  const [enginePrompts, setEnginePrompts] = useState<SpeakingPrompt[]>([]);
  const [promptPreview, setPromptPreview] = useState("");
  const [selectedAudioUrl, setSelectedAudioUrl] = useState("");
  const [selectedImageUrl, setSelectedImageUrl] = useState("");
  const [selectedVideoUrl, setSelectedVideoUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const limit = 25;
  const allOptions = useMemo(() => catalog.flatMap((group) => group.formats.map((item) => ({ groupCode: group.code, value: item.code, label: `${group.label} · ${questionTypes.find((type) => type.code === item.code)?.name ?? item.label}${item.status === "ACTIVE" && group.isActive ? "" : " · Ngừng hoạt động"}`, format: item, enabled: item.isActive && item.status === "ACTIVE" && group.isActive }))), [catalog, questionTypes]);
  const options = allOptions.filter((item) => item.enabled);
  const filterSkillCode = skill === "GRAMMAR" || skill === "VOCABULARY" ? "GRAMMAR_VOCABULARY" : skill;
  const supportsSkill = (item: QuestionFormatGroup["formats"][number]) => !filterSkillCode || skill === "INTEGRATED" || item.applicableSkills.includes(filterSkillCode as QuestionSkill) || item.primarySkill === (skill as QuestionSkill);
  const groupOptions = catalog.filter((group) => group.isActive && group.formats.some((item) => item.isActive && item.status === "ACTIVE" && supportsSkill(item))).map((group) => ({ value: group.code, label: group.label }));
  const subtypeOptions = allOptions.filter((item) => item.enabled && (!skill || supportsSkill(item.format)) && (!groupCode || item.groupCode === groupCode)).map(({ value, label }) => ({ value, label }));
  const selectedFormat = allOptions.find((item) => item.value === formatCode)?.format;
  const selectedQuestionType = editingType?.code === formatCode ? editingType : questionTypes.find((type) => type.code === formatCode);
  const allowedSkills = selectedFormat?.applicableSkills ?? [];
  const skillOptions = skills.filter((item) => item.value === "VOCABULARY" || item.value === "GRAMMAR" ? allowedSkills.includes("GRAMMAR_VOCABULARY") : allowedSkills.includes(item.value as QuestionSkill));

  const load = useCallback(async () => {
    if (!current) { setRows([]); setTotal(0); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ subjectId: String(current.id), page: String(page), limit: String(limit) });
      if (search) params.set("query", search);
      if (groupCode) params.set("groupCode", groupCode);
      if (format) params.set("formatCode", format);
      if (skill) params.set("skill", skill);
      if (status) params.set("status", status);
      const result = await apiFetch<BankResponse>("/api/v1/question-bank?" + params);
      setRows(result.data); setTotal(result.total);
    } catch (cause) { setError(errText(cause)); }
    finally { setLoading(false); }
  }, [current, page, search, format, groupCode, skill, status]);

  useEffect(() => { const timer = window.setTimeout(() => setSearch(query.trim()), 250); return () => window.clearTimeout(timer); }, [query]);
  useEffect(() => {
    if (!current) return;
    let active = true;
    Promise.all([
      apiFetch<QuestionFormatGroup[]>("/api/v1/question-formats?subjectId=" + current.id),
      apiFetch<Unit[]>("/api/v1/units?subjectId=" + current.id),
      apiFetch<{ data: AudioAsset[] }>("/api/v1/audio-library?subjectId=" + current.id),
      apiFetch<{ data: ImageAsset[] }>("/api/v1/image-library?subjectId=" + current.id),
      apiFetch<{ data: QuestionTypeDefinition[] }>("/api/v1/question-type-definitions"),
    ]).then(([formats, subjectUnits, audioLibrary, imageLibrary, engineTypes]) => { if (active) { setCatalog(formats); setUnits(subjectUnits); setAudioAssets(audioLibrary.data); setImageAssets(imageLibrary.data); setQuestionTypes(engineTypes.data); } })
      .catch((cause) => { if (active) setError(errText(cause)); });
    return () => { active = false; };
  }, [current]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  function configurationFor(code: string) { const definition = questionTypes.find((type) => type.code === code); return definition ? createSpeakingConfiguration(definition) : null; }
  function changeFormat(code: string) { setEditingType(null); setFormatCode(code); setQuestionConfiguration(configurationFor(code)); setEnginePrompts([]); const definition=questionTypes.find((item)=>item.code===code); setAuthoringData(definition ? defaultAuthoringData(definition.authoringFields ?? []) : {}); }
  function startCreate() { const code = options[0]?.value ?? ""; setEditingType(null); setFormatCode(code); setQuestionConfiguration(configurationFor(code)); setEnginePrompts([]); setPromptPreview(""); setSelectedAudioUrl(""); setSelectedImageUrl(""); setSelectedVideoUrl(""); const definition=questionTypes.find((item)=>item.code===code); setAuthoringData(definition ? defaultAuthoringData(definition.authoringFields ?? []) : {}); setEditor("new"); setError(""); }
  function startEdit(row: BankQuestion) { const legacyConfig = row.data.question.questionConfiguration; const latestDefinition=questionTypes.find((item)=>item.code===row.questionFormatCode); const pinnedDefinition=row.questionFormatSnapshot.engineDefinition; const definition=pinnedDefinition?.code===row.questionFormatCode ? pinnedDefinition : latestDefinition; const stored=row.data.question.authoringData ?? {}; setEditingType(definition ?? null); setFormatCode(row.questionFormatCode); setQuestionConfiguration(row.questionConfiguration ?? legacyConfig ?? (definition ? createSpeakingConfiguration(definition) : null)); setEnginePrompts(row.prompts ?? (legacyConfig as (SpeakingQuestionConfiguration & { prompts?: SpeakingPrompt[] }) | null)?.prompts ?? []); setPromptPreview(row.data.question.promptText ?? ""); setSelectedAudioUrl(row.data.question.audioUrl ?? ""); setSelectedImageUrl(row.data.question.imageUrl ?? ""); setSelectedVideoUrl(String(row.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? "")); setAuthoringData({...defaultAuthoringData(definition?.authoringFields ?? []),...stored,...(stored.prompt===undefined&&row.data.question.promptText?{prompt:row.data.question.promptText}:{}),...(stored.image===undefined&&row.data.question.imageUrl?{image:row.data.question.imageUrl}:{}),...(stored.audio===undefined&&row.data.question.audioUrl?{audio:row.data.question.audioUrl}:{})}); setEditor(row); setError(""); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || !editor || !formatCode || !selectedFormat) return;
    const form = new FormData(event.currentTarget);
    const promptText = String(authoringData.prompt ?? "").trim() || firstAuthoringText(selectedQuestionType?.authoringFields,authoringData) || String(form.get("promptText") ?? "").trim();
    const authoringImageUrl = typeof authoringData.image === "string" && authoringData.image ? authoringData.image : selectedImageUrl;
    const authoringAudioUrl = typeof authoringData.audio === "string" && authoringData.audio ? authoringData.audio : selectedAudioUrl;
    const authoringVideoUrl = typeof authoringData.video === "string" && authoringData.video ? authoringData.video : selectedVideoUrl;
    const answer = String(form.get("answer") ?? "").trim();
    const componentData: Record<string, string> = editor !== "new" && editor.questionFormatCode === formatCode ? { ...(editor.data.question.componentData ?? {}) } : {};
    for (const component of selectedFormat.componentSchema ?? []) {
      const value = String(form.get(`componentData_${component.id}`) ?? "").trim();
      if (value) componentData[component.id] = value;
      else delete componentData[component.id];
    }
    const question = {
      type: String(form.get("type") ?? "QUESTION") as ItemType,
      skillTag: String(form.get("skillTag") ?? selectedFormat.primarySkill) as SkillTag,
      questionType: formatCode,
      responseMode: selectedFormat.responseMode,
      promptText: promptText || null,
      imageUrl: authoringImageUrl || null,
      audioUrl: authoringAudioUrl || null,
      maxPoints: Number(form.get("maxPoints") ?? 1),
      difficulty: String(form.get("difficulty") ?? "EASY") as Difficulty,
      unitId: String(form.get("unitId") ?? "") ? Number(form.get("unitId")) : null,
      componentData: Object.keys(componentData).length ? componentData : null,
      authoringData,
      ...(selectedQuestionType && questionConfiguration ? { questionConfiguration: { ...questionConfiguration, responseTimeSec: Number(form.get("engineResponseTimeSec") ?? questionConfiguration.responseTimeSec), preparationTimeSec: Number(form.get("enginePreparationTimeSec") ?? questionConfiguration.preparationTimeSec) } } : {}),
    };
    const promptsToSave = enginePrompts.length ? enginePrompts : authoringPromptRows(selectedQuestionType?.authoringFields,authoringData);
    if (selectedQuestionType?.authoringFields?.length) {
      const authoringError = validateQuestionAuthoringFields(selectedQuestionType.authoringFields, authoringData);
      if (authoringError) { setError(authoringError); return; }
    }
    if (selectedQuestionType && question.questionConfiguration) { const configError = validateSpeakingConfiguration(selectedQuestionType, question.questionConfiguration, promptsToSave); if (configError) { setError(configError); return; } }
    if ((selectedFormat.mediaConfig?.image?.required || selectedFormat.requiresImage) && !question.imageUrl) { setError("D\u1ea1ng c\u00e2u h\u1ecfi n\u00e0y y\u00eau c\u1ea7u \u1ea3nh. H\u00e3y ch\u1ecdn \u1ea3nh t\u1eeb th\u01b0 vi\u1ec7n m\u00f4n h\u1ecdc tr\u01b0\u1edbc khi l\u01b0u."); return; }
    const hasAudio = Boolean(question.audioUrl || (editor !== "new" && (editor.data.hostStimulus?.audioUrl || editor.data.stimuli?.some((stimulus) => stimulus.audioUrl))));
    if ((selectedFormat.mediaConfig?.audio?.required || selectedFormat.requiresAudio) && !hasAudio) { setError("Dạng câu hỏi này yêu cầu audio. Thêm audio vào câu hỏi hoặc dữ liệu nghe trước khi lưu."); return; }
    const existingAnswerKeys = editor === "new" ? [] : editor.data.answerKeys;
    const answerKeys = answer
      ? [{ ...(existingAnswerKeys[0] ?? {}), fullMarkAnswer: answer, acceptedVariants: String(form.get("variants") ?? "").split("\n").map((item) => item.trim()).filter(Boolean) }, ...existingAnswerKeys.slice(1)]
      : existingAnswerKeys;
    const oldImageUrl = editor === "new" ? null : editor.data.question.imageUrl ?? null;
    const oldAudioUrl = editor === "new" ? null : editor.data.question.audioUrl ?? null;
    const oldVideoUrl = editor === "new" ? null : editor.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? null;
    const stimuli = (editor === "new" ? [] : editor.data.stimuli ?? []).filter((stimulus) => stimulus.imageUrl !== oldImageUrl && stimulus.audioUrl !== oldAudioUrl && stimulus.videoUrl !== oldVideoUrl && !(typeof stimulus.title === "string" && stimulus.title.startsWith("dynamic-authoring:")));
    let stimulusOrder = stimuli.reduce((maximum, stimulus) => Math.max(maximum, Number(stimulus.orderNo) || 0), 0) + 1;
    for (const stimulus of authoringPromptStimuli(selectedQuestionType?.authoringFields, authoringData)) stimuli.push({ orderNo: stimulusOrder++, ...stimulus });
    if (authoringImageUrl) stimuli.push({ orderNo: stimulusOrder++, type: "IMAGE", title: "Picture stimulus", content: null, imageUrl: authoringImageUrl });
    if (authoringAudioUrl) stimuli.push({ orderNo: stimulusOrder++, type: "AUDIO", title: "Audio stimulus", content: null, audioUrl: authoringAudioUrl });
    if (authoringVideoUrl) stimuli.push({ orderNo: stimulusOrder, type: "VIDEO", title: "Video stimulus", content: null, videoUrl: authoringVideoUrl });
    const body = {
      ...(editor === "new" ? { subjectId: current.id } : {}),
      questionFormatCode: formatCode, question,
      prompts: promptsToSave.map((prompt, index) => ({ ...prompt, orderNo: index + 1 })).filter((prompt) => prompt.promptText.trim()),
      answerKeys,
      hostStimulus: editor === "new" ? null : editor.data.hostStimulus ?? null, stimuli,
      scoringRule: editor === "new" ? null : editor.data.scoringRule ?? null,
      status: editor === "new" ? "ACTIVE" : String(form.get("status") ?? editor.status),
    };
    setBusy(true); setError("");
    try {
      if (editor === "new") await apiFetch("/api/v1/question-bank", { method: "POST", body: JSON.stringify(body) });
      else await apiFetch("/api/v1/question-bank/" + editor.id, { method: "PATCH", body: JSON.stringify(body) });
      setEditor(null); setNotice(editor === "new" ? "Đã thêm câu hỏi vào kho môn học." : "Đã cập nhật câu hỏi.");
      await load();
    } catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }
  async function remove(row: BankQuestion) {
    if (!window.confirm("Xóa câu hỏi khỏi kho? Câu đã sao chép vào đề vẫn được giữ.")) return;
    setBusy(true); setError("");
    try { await apiFetch("/api/v1/question-bank/" + row.id, { method: "DELETE" }); setNotice("Đã xóa câu hỏi khỏi kho."); await load(); }
    catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }

  return <WorkspacePageFrame active="questions" title="Kho câu hỏi">{() => <div className={`content-wrap ${styles.page}`}>
    <section className={`builder-heading ${styles.heading}`}><div><div className="eyebrow"><span className="eyebrow-dot" />NGÂN HÀNG CÂU HỎI <span className={styles.headingSubject}>{current?.code ?? ""}</span></div><h1>Kho câu hỏi</h1><p>Quản lý câu hỏi dùng chung trong môn học, độc lập với Template và bộ đề.</p></div><button className={`primary-button ${styles.createButton}`} onClick={startCreate} disabled={!current || !options.length}><Plus size={16} />Tạo câu hỏi</button></section>
    {notice && <div className="management-notice"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng"><X size={14} /></button></div>}
    {error && !editor && <div className="api-error" role="alert">{error}</div>}
    <section className={`panel question-bank-panel ${styles.panel}`}><header className={`panel-heading ${styles.panelHeading}`}><div><h2 className={styles.panelTitle}>Danh sách câu hỏi <span className="count-pill">{total}</span></h2><p className={styles.subjectName}>{current?.name ?? "Đang tải môn học"}</p></div><div className={`management-toolbar ${styles.filters}`}>
      <label className={`table-search ${styles.search}`}><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm nội dung câu hỏi..." aria-label="Tìm câu hỏi" /></label>
      <DropdownSelect ariaLabel="Lọc theo kỹ năng" value={skill} onChange={(value) => { setSkill(value); setGroupCode(""); setFormat(""); setPage(1); }} options={[{ value: "", label: "Tất cả kỹ năng" }, ...filterSkills]} />
      <DropdownSelect ariaLabel="Lọc theo nhóm dạng câu hỏi" value={groupCode} onChange={(value) => { setGroupCode(value); setFormat(""); setPage(1); }} options={[{ value: "", label: "Tất cả nhóm dạng" }, ...groupOptions]} />
      <DropdownSelect ariaLabel="Lọc theo dạng câu hỏi con" value={format} onChange={(value) => { setFormat(value); setPage(1); }} options={[{ value: "", label: "Tất cả dạng con" }, ...subtypeOptions]} />
      <DropdownSelect ariaLabel="Lọc theo trạng thái" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "", label: "Mọi trạng thái" }, { value: "ACTIVE", label: "Đang sử dụng" }, { value: "INACTIVE", label: "Ngừng sử dụng" }]} />
    </div></header>
    {loading ? <div className="builder-loading"><LoaderCircle size={19} />Đang tải kho câu hỏi…</div> : rows.length === 0 ? <div className="builder-empty"><FileQuestion size={23} /><b>{error ? "Không tải được dữ liệu" : "Kho môn học chưa có câu hỏi"}</b><span>{error || "Tạo câu hỏi đầu tiên cho môn học này."}</span></div> : <div className={styles.tableScroll}><table className={styles.questionTable}>
      <thead><tr><th>Mã</th><th>Câu hỏi</th><th>Dạng câu hỏi</th><th>Kỹ năng</th><th>Unit</th><th>Điểm</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{rows.map((row) => {
        const formatLabel = options.find((item) => item.value === row.questionFormatCode)?.label ?? row.questionFormatSnapshot?.label ?? row.questionFormatCode;
        const q = row.data.question;
        const unit = units.find((item) => item.id === q.unitId);
        const hasAudio = Boolean(q.audioUrl || row.data.hostStimulus?.audioUrl || row.data.stimuli?.some((stimulus) => stimulus.audioUrl));
        const skillLabel = skills.find((item) => item.value === row.skillTag)?.label ?? row.skillTag;
        const typeLabel = types.find((item) => item.value === q.type)?.label ?? q.type;
        return <tr key={row.id}>
          <td className={styles.idCell}>#{row.id}</td>
          <td className={styles.promptCell}><span className={styles.prompt}>{row.promptText || "Câu hỏi chưa có nội dung."}</span><small>{typeLabel}{q.imageUrl ? " · Có ảnh" : ""}{hasAudio ? " · Có audio" : ""}{row.data.answerKeys[0]?.fullMarkAnswer ? " · Đáp án: " + row.data.answerKeys[0].fullMarkAnswer : ""}</small></td>
          <td><span className={styles.formatBadge}>{formatLabel}</span></td>
          <td><span className={styles.skillBadge}>{skillLabel}</span></td>
          <td className={styles.unitCell}>{unit ? "U" + unit.unitNo + " · " + unit.unitName : "—"}</td>
          <td className={styles.pointsCell}>{Number(q.maxPoints)}</td>
          <td><span className={styles.statusBadge + " " + (row.status === "ACTIVE" ? styles.active : styles.inactive)}><i />{row.status === "ACTIVE" ? "Đang dùng" : "Ngừng dùng"}</span></td>
          <td><div className={styles.actions}><button className={"secondary-button " + styles.editButton} onClick={() => startEdit(row)}><Pencil size={14} />Sửa</button><button className={"icon-button " + styles.deleteButton} onClick={() => void remove(row)} disabled={busy} title="Xóa câu hỏi" aria-label={"Xóa câu hỏi " + row.id}><Trash2 size={15} /></button></div></td>
        </tr>;
      })}</tbody>
    </table></div>}
    <footer className={"table-footer " + styles.footer}><span>Trang {page} · {rows.length} / {total} câu</span><div><button className="icon-button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} aria-label="Trang trước"><ChevronLeft size={15} /></button><b>{page}</b><button className="icon-button" disabled={page * limit >= total || loading} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></footer>
    </section>
    {editor && <Portal><div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditor(null); }}><section className="question-modal" role="dialog" aria-modal="true" aria-labelledby="bank-editor-title"><header className="modal-header"><div><span className="modal-kicker">KHO MÔN HỌC</span><h2 id="bank-editor-title">{editor === "new" ? "Tạo câu hỏi" : "Cập nhật câu hỏi"}</h2><p>Không cần chọn Template hoặc bộ đề để lưu.</p></div><button className="icon-button" onClick={() => setEditor(null)} disabled={busy} aria-label="Đóng"><X size={17} /></button></header>
      {error && <div className="api-error" role="alert">{error}</div>}<form className="form-grid" onSubmit={(event) => void save(event)}>
        {selectedQuestionType?.authoringFields?.length ? <section className={`form-full ${styles.dynamicDefinitionFields}`}><div><h3>Trường theo định nghĩa</h3><p>Các trường này được tạo từ Question Type đang chọn.</p></div><DynamicAuthoringFields fields={selectedQuestionType.authoringFields} value={authoringData} onChange={(value) => { setAuthoringData(value); setPromptPreview(firstAuthoringText(selectedQuestionType.authoringFields,value)); setSelectedImageUrl(typeof value.image === "string" ? value.image : ""); setSelectedAudioUrl(typeof value.audio === "string" ? value.audio : ""); setSelectedVideoUrl(typeof value.video === "string" ? value.video : ""); }} /></section> : <label className="form-full">Nội dung câu hỏi<textarea name="promptText" rows={4} required value={promptPreview} onChange={(event) => setPromptPreview(event.target.value)} /></label>}
        <label className="form-full">Dạng câu hỏi<DropdownSelect ariaLabel="Dạng câu hỏi" value={formatCode} onChange={changeFormat} options={(editor === "new" ? options : allOptions).map(({ value, label }) => ({ value, label }))} placeholder="Chọn dạng câu hỏi" /></label>
        {selectedQuestionType && questionConfiguration && <section className={`form-full ${styles.engineAuthoring}`} aria-labelledby="qengine-settings-title">
          <div><h3 id="qengine-settings-title">Cấu hình Speaking Engine</h3><p>{selectedQuestionType.name} · {selectedQuestionType.description}</p></div>
          <div className="form-grid">
            <label>Thời gian chuẩn bị (giây)<input name="enginePreparationTimeSec" type="number" min="0" max="3600" value={questionConfiguration.preparationTimeSec} onChange={(event) => setQuestionConfiguration((current) => current ? { ...current, preparationTimeSec: Number(event.target.value) } : current)} /></label>
            <label>Thời gian trả lời (giây)<input name="engineResponseTimeSec" type="number" min="1" max="3600" value={questionConfiguration.responseTimeSec} onChange={(event) => setQuestionConfiguration((current) => current ? { ...current, responseTimeSec: Number(event.target.value) } : current)} /></label>
            <label>Cấu trúc task<DropdownSelect ariaLabel="Cấu trúc task" value={questionConfiguration.structure} onChange={(value) => setQuestionConfiguration((current) => current ? { ...current, structure: value as SpeakingQuestionConfiguration["structure"] } : current)} options={selectedQuestionType.structures.map((value) => ({ value, label: value.replaceAll("_", " ") }))} /></label>
            <label>Tương tác<DropdownSelect ariaLabel="Tương tác" value={questionConfiguration.interaction} onChange={(value) => setQuestionConfiguration((current) => current ? { ...current, interaction: value as SpeakingQuestionConfiguration["interaction"] } : current)} options={selectedQuestionType.interactions.map((value) => ({ value, label: value.replaceAll("_", " ") }))} /></label>
            {["MULTIPLE_PROMPTS", "COMPOSITE", "SEQUENTIAL"].includes(questionConfiguration.structure) && <div className={`form-full ${styles.enginePromptList}`}>
              <div className={styles.enginePromptHeading}><strong>Prompts theo thứ tự</strong><button type="button" className="secondary-button" onClick={() => setEnginePrompts((current) => [...current, { orderNo: current.length + 1, promptText: "" }])}><Plus size={14} />Thêm prompt</button></div>
              {enginePrompts.map((prompt, index) => <div className={styles.enginePromptRow} key={index}><label>Prompt {index + 1}<textarea rows={2} value={prompt.promptText} onChange={(event) => setEnginePrompts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, promptText: event.target.value } : item))} /></label><label>Hướng dẫn (tùy chọn)<input value={prompt.instructions ?? ""} onChange={(event) => setEnginePrompts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, instructions: event.target.value } : item))} /></label><button type="button" className="icon-button" aria-label={`Xóa prompt ${index + 1}`} onClick={() => setEnginePrompts((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /></button></div>)}
            </div>}
            <div className={`form-full ${styles.engineContract}`}><span>Structure</span><b>{questionConfiguration.structure.replaceAll("_", " ")}</b><span>Interaction</span><b>{questionConfiguration.interaction.replaceAll("_", " ")}</b><span>Response</span><b>Audio Response dùng chung</b></div>
            <div className={`form-full ${styles.enginePreview}`}><strong>Xem trước phía thí sinh</strong><p>{promptPreview || "Prompt sẽ hiển thị tại đây."}</p>{enginePrompts.length > 0 && <ol>{enginePrompts.map((prompt, index) => <li key={index}>{prompt.promptText || `Prompt ${index + 1}`}</li>)}</ol>}{formatCode === "PICTURE_DESCRIPTION" && selectedImageUrl ? <img src={selectedImageUrl} alt="Stimulus preview" /> : null}{selectedAudioUrl && <audio controls preload="metadata" src={selectedAudioUrl} aria-label="Audio stimulus preview" />}{selectedVideoUrl && <video controls preload="metadata" src={selectedVideoUrl} className="max-h-48 w-full rounded-lg" aria-label="Video stimulus preview" />}<span>◉  Bắt đầu ghi âm · {questionConfiguration.responseTimeSec} giây</span></div>
          </div>
        </section>}
        {(selectedFormat?.componentSchema ?? []).map((component) => <label className="form-full" key={component.id}>{component.label}{component.required ? " *" : ""}{(["RADIO_GROUP", "CHECKBOX_GROUP", "DROPDOWN", "DRAG_DROP", "SORTABLE_LIST", "RICH_TEXT", "ESSAY_EDITOR"].includes(component.type)) ? <textarea name={`componentData_${component.id}`} rows={3} required={component.required} defaultValue={editor === "new" || editor.questionFormatCode !== formatCode ? "" : editor.data.question.componentData?.[component.id] ?? ""} placeholder={component.instructions || component.label} /> : <input name={`componentData_${component.id}`} required={component.required} defaultValue={editor === "new" || editor.questionFormatCode !== formatCode ? "" : editor.data.question.componentData?.[component.id] ?? ""} placeholder={component.instructions || component.label} />}<small>{component.instructions || "Thông tin theo cấu hình dạng câu hỏi."}</small></label>)}
        <label>Kỹ năng<DropdownSelect key={formatCode} ariaLabel="Kỹ năng" name="skillTag" defaultValue={editor === "new" || !skillOptions.some((item) => item.value === editor.skillTag) ? selectedFormat?.primarySkill ?? "READING" : editor.skillTag} options={skillOptions} /></label>
        <label>Loại câu hỏi<DropdownSelect ariaLabel="Loại câu hỏi" name="type" defaultValue={editor === "new" ? "QUESTION" : editor.data.question.type} options={types} /></label>
        <label>Unit<DropdownSelect ariaLabel="Unit" name="unitId" defaultValue={editor === "new" || !editor.data.question.unitId ? "" : String(editor.data.question.unitId)} options={[{ value: "", label: "Không gắn Unit" }, ...units.map((unit) => ({ value: String(unit.id), label: "U" + unit.unitNo + " · " + unit.unitName }))]} /></label>
        <label>Độ khó<DropdownSelect ariaLabel="Độ khó" name="difficulty" defaultValue={editor === "new" ? "EASY" : editor.data.question.difficulty ?? "EASY"} options={difficulty} /></label>
        <label>Điểm tối đa<input name="maxPoints" type="number" min="0" step="0.1" required defaultValue={editor === "new" ? 1 : Number(editor.data.question.maxPoints)} /></label>
        {(selectedQuestionType?.stimuli.includes("IMAGE") || selectedFormat?.mediaConfig?.image?.enabled) && <label className="form-full">Stimulus hình ảnh trong thư viện môn học<DropdownSelect matchTriggerWidth ariaLabel="Chọn ảnh từ thư viện môn học" value={selectedImageUrl} onChange={(url) => { setSelectedImageUrl(url); setAuthoringData((value) => ({ ...value, image: url })); }} options={[{ value: "", label: "Không gắn ảnh" }, ...imageAssets.filter((asset) => !asset.archivedAt || asset.url === selectedImageUrl).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedImageUrl && !imageAssets.some((asset) => asset.url === selectedImageUrl) ? [{ value: selectedImageUrl, label: "Ảnh hiện đang gắn (URL cũ)" }] : [])]} /><small>Stimulus hình ảnh dùng chung, không phụ thuộc riêng vào Question Type. <a href="/image-library">Mở thư viện ảnh</a> để tải ảnh lên trước.</small>{selectedImageUrl && <img src={selectedImageUrl} alt="Xem trước ảnh câu hỏi" style={{ display: "block", maxWidth: "100%", maxHeight: 180, objectFit: "contain", objectPosition: "left center", marginTop: 10, border: "1px solid #e2e8f0", borderRadius: 8, background: "#f8fafc" }} />}</label>}
        {(selectedQuestionType?.stimuli.includes("AUDIO") || selectedFormat?.mediaConfig?.audio?.enabled) && <label className="form-full">Stimulus audio trong thư viện môn học<DropdownSelect matchTriggerWidth ariaLabel="Chọn audio từ thư viện môn học" value={selectedAudioUrl} onChange={(url) => { setSelectedAudioUrl(url); setAuthoringData((value) => ({ ...value, audio: url })); }} options={[{ value: "", label: "Không gắn audio" }, ...audioAssets.filter((asset) => !asset.archivedAt).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedAudioUrl && !audioAssets.some((asset) => asset.url === selectedAudioUrl) ? [{ value: selectedAudioUrl, label: "Audio hiện đang gắn" }] : [])]} /><small>Stimulus audio có thể được dùng bởi nhiều loại câu hỏi. <a href="/audio-library">Mở thư viện audio</a> để tải tệp lên trước.</small></label>}
        {selectedQuestionType?.stimuli.includes("VIDEO") && <label className="form-full">Stimulus video<input type="url" value={selectedVideoUrl} onChange={(event) => setSelectedVideoUrl(event.target.value)} placeholder="https://.../stimulus.mp4" /><small>Dán URL video được lưu trong kho media; URL được đóng gói cùng đề thi.</small></label>}
        <label className="form-full">Đáp án / hướng dẫn chấm<textarea name="answer" rows={3} defaultValue={editor === "new" ? "" : editor.data.answerKeys[0]?.fullMarkAnswer ?? ""} /></label>
        <label className="form-full">Đáp án khác được chấp nhận<textarea name="variants" rows={2} defaultValue={editor === "new" ? "" : (editor.data.answerKeys[0]?.acceptedVariants ?? []).join("\n")} placeholder="Mỗi đáp án một dòng" /></label>
        {editor !== "new" && <label>Trạng thái<DropdownSelect ariaLabel="Trạng thái câu hỏi" name="status" defaultValue={editor.status} options={[{ value: "ACTIVE", label: "Đang sử dụng" }, { value: "INACTIVE", label: "Ngừng sử dụng" }]} /></label>}
        <footer className={styles.editorFooter}><span>{selectedFormat?.responseMode === "SPEAK_ALOUD" ? "Trả lời bằng lời nói" : "Trả lời bằng văn bản"}</span><button type="button" className="secondary-button" onClick={() => setEditor(null)} disabled={busy}>Hủy</button><button type="submit" className="primary-button" disabled={busy || !formatCode}>{busy ? <><LoaderCircle size={14} />Đang lưu</> : <><Plus size={14} />Lưu câu hỏi</>}</button></footer>
      </form></section></div></Portal>}
    </div>}</WorkspacePageFrame>;
}
export default function IndependentQuestionBank() { return <BankPageContent />; }
