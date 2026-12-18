"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Eye, FileQuestion, FileImage, FileMusic, LoaderCircle, Pencil, Plus, Search, Settings2, Trash2, Upload, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import Portal from "@/components/exam/Portal";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DynamicAuthoringFields, { defaultAuthoringData } from "@/components/question-bank/DynamicAuthoringFields";
import QuestionCandidatePreview from "@/components/question-bank/QuestionCandidatePreview";
import { apiFetch } from "@/lib/api";
import { getSessionAccount } from "@/lib/session";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import type { Subject } from "@/lib/subjects";
import type { QuestionFormatGroup, QuestionSkill } from "@/lib/question-formats";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";
import { useGlobalSemesterSelection } from "@/lib/global-semester";
import { createSpeakingConfiguration, validateQuestionAuthoringFields, validateSpeakingConfiguration, type QuestionAuthoringField, type QuestionTypeDefinition, type QuestionTypeDefinitionConfig, type SpeakingPrompt, type SpeakingQuestionConfiguration } from "@/lib/question-engine";
import type { CognitiveLevel, Difficulty, ItemType, SkillTag } from "@/lib/questions";
import styles from "./IndependentQuestionBank.module.css";

type BankQuestion = {
  id: number; archivedAt?: string | null; semesterId: number | null; semester: Pick<AcademicSemester, "id" | "code" | "name" | "academicYear"> | null; questionFormatCode: string; questionFormatVersion: number; workflowStatus: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED"; rejectionReason?: string | null; createdBy?: { id: number; fullName: string; email: string } | null; questionConfigurationId?: number | null; questionConfigurationVersionId?: string | number | null; questionFormatSnapshot: { label?: string; name?: string; kind?: string; configurationId?: number; configurationVersionId?: string; definition?: QuestionConfigurationDefinition; questionType?: { version?: number; definition?: QuestionTypeDefinitionConfig }; engineDefinition?: QuestionTypeDefinition };
  questionConfiguration?: SpeakingQuestionConfiguration | null;
  prompts?: SpeakingPrompt[];
  skillTag: SkillTag | null; status: "ACTIVE" | "INACTIVE"; promptText: string | null;
  data: { rubricId?: number | null; question: { type: ItemType; skillTag?: SkillTag | null; responseMode: "WRITE" | "SPEAK_ALOUD"; promptText: string | null; imageUrl?: string | null; audioUrl?: string | null; maxPoints: number | string; difficulty: Difficulty | null; cognitiveLevel?: CognitiveLevel | null; unitId?: number | null; componentData?: Record<string, string> | null; authoringData?: Record<string, unknown> | null; questionConfiguration?: SpeakingQuestionConfiguration | null }; answerKeys: Array<{ fullMarkAnswer: string; acceptedVariants?: string[]; partialAnswer?: string | null; partialPoints?: number | string | null; notes?: string | null }>; hostStimulus?: { audioUrl?: string | null; [key: string]: unknown } | null; stimuli?: Array<{ audioUrl?: string | null; [key: string]: unknown }>; scoringRule?: Record<string, unknown> | null };
};
type BankResponse = { data: BankQuestion[]; total: number; page: number; limit: number };
const workflowStatusLabels = { DRAFT: "Bản nháp", SUBMITTED: "Chờ duyệt", APPROVED: "Đã phê duyệt", REJECTED: "Bị từ chối" } as const;
const audioResponseModes = new Set(["SPEAK_ALOUD", "AUDIO_RESPONSE", "READ_ALOUD", "LISTEN_AND_REPEAT", "MULTIPLE_RESPONSE_SEGMENTS", "SEQUENTIAL_RESPONSE", "AUDIO_RECORDING"]);
type Unit = { id: number; unitNo: number; unitName: string };
type QuestionConfigurationDefinition = { version: number; questionType?: { id: number; code: string; versionId: string | number; implementationKey: string }; fields: Array<{ key: string; enabled: boolean; required?: boolean; defaultValue?: unknown; validation?: Record<string, unknown>; displayOrder?: number }>; response: { mode: string; responsePerPrompt?: boolean; segments?: string; preparationTimeSec?: number; responseTimeSec?: number }; behavior: Record<string, unknown>; grading: { maxPoints: number; strategy: string; partialCredit?: boolean }; tagIds: number[] };
type QuestionConfigurationRow = { id: number; scope?: "GLOBAL" | "SUBJECT"; subjectIds?: number[]; subjects?: Array<{ id: number; code: string; name: string }>; code: string; name: string; description?: string | null; status: string; questionType: { id: number; code: string; name: string; implementationKey: string | null; status?: string; runtimeSupported?: boolean }; tags: Array<{ tag: { id: number; code: string; name: string; color: string } } | { id: number; code: string; name: string; color: string }>; version: { id: string | number; version: number; definition: QuestionConfigurationDefinition; questionTypeVersion?: { version: number; definition?: QuestionTypeDefinitionConfig } } | null };
type AudioAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type ImageAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type Editor = BankQuestion | "new" | null;
type LecturerViewMode = "mine" | "shared";
type WizardStep = "content" | "setup" | "media" | "grading";
type CreateStep = "content" | "setup" | "grading";
const createSteps: Array<{ id: CreateStep; title: string; description: string }> = [
  { id: "content", title: "Nội dung", description: "Chọn dạng câu hỏi và nhập nội dung" },
  { id: "setup", title: "Phân loại", description: "Gắn Unit và chọn mức độ phù hợp" },
  { id: "grading", title: "Đáp án & tư liệu", description: "Thêm đáp án, rubric hoặc tư liệu cần thiết" },
];
const types: Array<{ value: ItemType; label: string }> = [{ value: "QUESTION", label: "Câu hỏi" }, { value: "BLANK", label: "Điền từ" }, { value: "WRITING", label: "Bài viết" }, { value: "REPRODUCTION", label: "Tái hiện" }, { value: "ROLE_PLAY", label: "Đóng vai" }, { value: "FOLLOW_UP", label: "Phỏng vấn" }];
const skills: Array<{ value: SkillTag; label: string }> = [{ value: "READING", label: "Đọc" }, { value: "LISTENING", label: "Nghe" }, { value: "WRITING", label: "Viết" }, { value: "SPEAKING", label: "Nói" }, { value: "VOCABULARY", label: "Từ vựng" }, { value: "GRAMMAR", label: "Ngữ pháp" }, { value: "INTEGRATED", label: "Tích hợp" }];
const difficulty = [{ value: "EASY", label: "Dễ" }, { value: "AVERAGE", label: "Trung bình" }, { value: "CHALLENGING", label: "Khó" }, { value: "VERY_CHALLENGING", label: "Rất khó" }];
const cognitiveLevels = [{ value: "RECOGNIZE", label: "Nhận biết" }, { value: "UNDERSTAND", label: "Thông hiểu" }, { value: "APPLY", label: "Vận dụng" }, { value: "ADVANCED_APPLY", label: "Vận dụng cao" }];
const difficultyLabel = (value: Difficulty | null | undefined) => difficulty.find((option) => option.value === value)?.label ?? "—";
const cognitiveLevelLabel = (value: CognitiveLevel | null | undefined) => cognitiveLevels.find((option) => option.value === value)?.label ?? "—";
const difficultyTone = (value: Difficulty | null | undefined) => value ? styles[`difficulty${value}`] : styles.levelUnset;
const cognitiveTone = (value: CognitiveLevel | null | undefined) => value ? styles[`cognitive${value}`] : styles.levelUnset;
type SubjectRubric = { id: number; name: string; description?: string | null; criteria: Array<{ id: string; name: string; maxPoints: number }> };
const errText = (error: unknown) => error instanceof Error ? error.message : "Không thể kết nối với API.";
function firstAuthoringText(fields: QuestionTypeDefinition["authoringFields"], value: Record<string, unknown>): string {
  for (const field of [...(fields ?? [])].sort((a,b)=>a.displayOrder-b.displayOrder)) {
    const current=value[field.key];
    if (["TEXT","TEXTAREA","RICH_TEXT"].includes(field.type) && typeof current === "string" && current.trim()) return current.trim();
    if (field.type === "GROUP" && current && typeof current === "object" && !Array.isArray(current)) { const nested=firstAuthoringText(field.children,current as Record<string,unknown>); if(nested)return nested; }
  }
  return "";
}
function firstTypedValue(fields: QuestionAuthoringField[], value: Record<string, unknown>, type: QuestionAuthoringField["type"]): string {
  for (const field of [...fields].sort((a, b) => a.displayOrder - b.displayOrder)) {
    const current = value[field.key];
    if (field.type === type && typeof current === "string" && current.trim()) return current.trim();
    if (field.type === "GROUP" && current && typeof current === "object" && !Array.isArray(current)) { const nested = firstTypedValue(field.children ?? [], current as Record<string, unknown>, type); if (nested) return nested; }
    if (field.type === "REPEATABLE_GROUP" && Array.isArray(current)) { for (const row of current) if (row && typeof row === "object" && !Array.isArray(row)) { const nested = firstTypedValue(field.children ?? [], row as Record<string, unknown>, type); if (nested) return nested; } }
  }
  return "";
}
function configurationTypeDefinition(configuration: QuestionConfigurationRow | null): QuestionTypeDefinitionConfig | null {
  return configuration?.version?.questionTypeVersion?.definition ?? null;
}
function configurationAuthoringFields(configuration: QuestionConfigurationRow | null): QuestionAuthoringField[] {
  const typeDefinition = configurationTypeDefinition(configuration);
  const definition = configuration?.version?.definition;
  if (!typeDefinition || !definition) return [];
  const overrides = new Map(definition.fields.filter((field) => field.enabled).map((field) => [field.key, field]));
  return typeDefinition.fields.filter((field) => overrides.has(field.key)).map((field) => {
    const override = overrides.get(field.key)!;
    return { ...field, required: override.required ?? field.required, ...(override.defaultValue !== undefined ? { defaultValue: override.defaultValue } : {}), ...(override.validation ? { validation: override.validation } : {}), ...(override.displayOrder !== undefined ? { displayOrder: override.displayOrder } : {}) };
  });
}
function removeAudioInapplicableFields(fields: QuestionAuthoringField[], responseMode: string): QuestionAuthoringField[] {
  if (!audioResponseModes.has(responseMode)) return fields;
  return fields.flatMap((field) => {
    const searchable = `${field.key} ${field.label}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("vi");
    if (/(word.?limit|word.?count|gioi.?han.?so.?tu|so.?tu.?toi.?da)/i.test(searchable)) return [];
    if (field.children?.length) return [{ ...field, children: removeAudioInapplicableFields(field.children, responseMode) }];
    return [field];
  });
}
function normalizeConfiguration(row: QuestionConfigurationRow): QuestionConfigurationRow {
  const tagRows = row.tags.map((entry) => "tag" in entry ? entry.tag : entry);
  return { ...row, tags: tagRows.map((tag) => ({ tag })) };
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

function BankPageContent({ current, createOnly = false }: { current: Subject | null; createOnly?: boolean }) {
  const router = useRouter();
  const [catalog, setCatalog] = useState<QuestionFormatGroup[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [rubrics, setRubrics] = useState<SubjectRubric[]>([]);
  const [rubricsLoadedForSubjectId, setRubricsLoadedForSubjectId] = useState<number | null>(null);
  const [selectedRubricId, setSelectedRubricId] = useState("");
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>([]);
  const [rows, setRows] = useState<BankQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("");
  const [questionType, setQuestionType] = useState<ItemType | "">("");
  const [workflowStatus, setWorkflowStatus] = useState("");
  const [archiveStatus, setArchiveStatus] = useState<"CURRENT" | "ARCHIVED" | "ALL">("CURRENT");
  const [role, setRole] = useState<"ADMIN" | "MANAGER" | "LECTURER" | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [lecturerViewMode, setLecturerViewMode] = useState<LecturerViewMode>("mine");
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [localSemesterFilter, setLocalSemesterFilter] = useState("CURRENT");
  const [globalSemesterId] = useGlobalSemesterSelection();
  const [editor, setEditor] = useState<Editor>(null);
  const [detail, setDetail] = useState<BankQuestion | null>(null);
  const [rejecting, setRejecting] = useState<BankQuestion | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [editTab, setEditTab] = useState<WizardStep>("content");
  const [createStep, setCreateStep] = useState<CreateStep>("content");
  const createFormRef = useRef<HTMLFormElement>(null);
  const createStepHeadingRef = useRef<HTMLHeadingElement>(null);
  const [formatCode, setFormatCode] = useState("");
  const [questionConfigurations, setQuestionConfigurations] = useState<QuestionConfigurationRow[]>([]);
  const [configSubjectId, setConfigSubjectId] = useState<number | null>(null);
  const [questionConfigurationId, setQuestionConfigurationId] = useState("");
  const [pinnedConfiguration, setPinnedConfiguration] = useState<QuestionConfigurationRow | null>(null);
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
  useEffect(() => { void getSessionAccount().then((account) => { setRole(account.role); setAccountId(account.id); }).catch(() => { setRole(null); setAccountId(null); }); }, []);
  const limit = 25;
  const allOptions = useMemo(() => catalog.flatMap((group) => group.formats.map((item) => ({ groupCode: group.code, value: item.code, label: `${group.label} · ${questionTypes.find((type) => type.code === item.code)?.name ?? item.label}${item.status === "ACTIVE" && group.isActive ? "" : " · Ngừng hoạt động"}`, format: item, enabled: item.isActive && item.status === "ACTIVE" && group.isActive }))), [catalog, questionTypes]);
  const options = allOptions.filter((item) => item.enabled);
  const subtypeOptions = allOptions.filter((item) => item.enabled);
  const selectedFormat = allOptions.find((item) => item.value === formatCode)?.format;
  const selectedQuestionType = editingType?.code === formatCode ? editingType : questionTypes.find((type) => type.code === formatCode);
  const selectedConfiguration = pinnedConfiguration ?? questionConfigurations.find((configuration) => String(configuration.id) === questionConfigurationId) ?? null;
  const orderedSemesters = useMemo(() => sortSemestersNewestFirst(semesters.filter((semester) => semester.isActive)), [semesters]);
  const currentSemester = orderedSemesters.find((semester) => semester.isCurrent) ?? orderedSemesters[0] ?? null;
  const currentSemesterId = currentSemester?.id;
  const globalSemesterFilter = globalSemesterId === "ALL" ? "ALL" : globalSemesterId && orderedSemesters.some((semester) => String(semester.id) === globalSemesterId) ? globalSemesterId : "CURRENT";
  const semesterFilter = createOnly ? globalSemesterFilter : localSemesterFilter;
  const currentSubjectId = current?.id;
  useEffect(() => {
    if (!currentSubjectId || (role !== "ADMIN" && role !== "MANAGER") || (semesterFilter === "CURRENT" && !currentSemesterId)) return;
    let active = true;
    const params = new URLSearchParams({ subjectId: String(currentSubjectId), page: "1", limit: "1", workflowStatus: "SUBMITTED" });
    if (semesterFilter !== "ALL") {
      const semesterId = semesterFilter === "CURRENT" ? currentSemesterId : Number(semesterFilter);
      if (semesterId) params.set("semesterId", String(semesterId));
    }
    void apiFetch<BankResponse>("/api/v1/question-bank?" + params)
      .then((result) => { if (active) setPendingReviewCount(result.total); })
      .catch(() => { if (active) setPendingReviewCount(0); });
    return () => { active = false; };
  }, [currentSubjectId, role, semesterFilter, currentSemesterId]);
  const selectedSemesterId = semesterFilter === "ALL" || semesterFilter === "CURRENT" ? String(currentSemesterId ?? "") : semesterFilter;
  const activeConfigurations = useMemo(() => questionConfigurations.filter((configuration) => configSubjectId === current?.id && configuration.status === "ACTIVE" && configuration.questionType.status === "ACTIVE" && configuration.questionType.runtimeSupported && Boolean(configuration.questionType.implementationKey)), [questionConfigurations, configSubjectId, current?.id]);
  const visibleConfigurations = activeConfigurations;
  const configurationFields = configurationAuthoringFields(selectedConfiguration);
  const configMode = Boolean(selectedConfiguration && (editor === "new" || (editor !== null && editor.questionConfigurationId)));
  const isExistingQuestion = editor !== null && editor !== "new";
  const responseModeForFields = selectedConfiguration?.version?.definition.response.mode ?? selectedFormat?.responseMode ?? "";
  const authoringFields = removeAudioInapplicableFields(configMode ? configurationFields : selectedQuestionType?.authoringFields ?? [], responseModeForFields);
  const gradingAuthoringKeys = new Set(["acceptedAnswers", "answers", "correctAnswer", "caseSensitive", "tolerance"]);
  const contentAuthoringFields = authoringFields.filter((field) => !gradingAuthoringKeys.has(field.key));
  const gradingAuthoringFields = authoringFields.filter((field) => gradingAuthoringKeys.has(field.key));
  const hasConfiguredAcceptedAnswers = gradingAuthoringFields.some((field) => field.key === "acceptedAnswers");
  const configTypeDefinition = configurationTypeDefinition(selectedConfiguration);
  const allowedSkills = selectedFormat?.applicableSkills ?? [];
  const skillOptions = skills.filter((item) => item.value === "VOCABULARY" || item.value === "GRAMMAR" ? allowedSkills.includes("GRAMMAR_VOCABULARY") : allowedSkills.includes(item.value as QuestionSkill));
  const needsRubric = Boolean(selectedConfiguration?.version?.definition.grading.strategy === "MANUAL_RUBRIC" || (configMode ? ["AUDIO_RESPONSE", "READ_ALOUD", "LISTEN_AND_REPEAT", "MULTIPLE_RESPONSE_SEGMENTS", "SEQUENTIAL_RESPONSE", "AUDIO_RECORDING"].includes(selectedConfiguration?.version?.definition.response.mode ?? "") : selectedFormat?.responseMode === "SPEAK_ALOUD"));
  const rubricsLoading = Boolean(current && rubricsLoadedForSubjectId !== current.id);
  const hasImageResource = Boolean(selectedQuestionType?.stimuli.includes("IMAGE") || configTypeDefinition?.stimuli.includes("IMAGE") || selectedFormat?.mediaConfig?.image?.enabled);
  const hasAudioResource = Boolean(selectedQuestionType?.stimuli.includes("AUDIO") || configTypeDefinition?.stimuli.includes("AUDIO") || selectedFormat?.mediaConfig?.audio?.enabled);
  const hasVideoResource = Boolean(selectedQuestionType?.stimuli.includes("VIDEO") || configTypeDefinition?.stimuli.includes("VIDEO"));
  const createStepIndex = createSteps.findIndex((step) => step.id === createStep);

  useEffect(() => {
    if (!createOnly || editor !== "new") return;
    createFormRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    createStepHeadingRef.current?.focus({ preventScroll: true });
  }, [createOnly, createStep, editor]);

  const load = useCallback(async () => {
    if (!current) { setRows([]); setTotal(0); setLoading(false); return; }
    if (semesterFilter === "CURRENT" && !currentSemesterId) { setRows([]); setTotal(0); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ subjectId: String(current.id), page: String(page), limit: String(limit) });
      if (role === "LECTURER" && lecturerViewMode === "shared") params.set("approvedOnly", "true");
      if (search) params.set("query", search);
      if (format) params.set("formatCode", format);
      if (questionType) params.set("questionType", questionType);
      if (workflowStatus) params.set("workflowStatus", workflowStatus);
      if (role === "ADMIN" || role === "MANAGER") params.set("archiveStatus", archiveStatus);
      if (semesterFilter !== "ALL") {
        const selectedFilterSemesterId = semesterFilter === "CURRENT" ? currentSemesterId : Number(semesterFilter);
        if (selectedFilterSemesterId) params.set("semesterId", String(selectedFilterSemesterId));
      }
      const result = await apiFetch<BankResponse>("/api/v1/question-bank?" + params);
      setRows(result.data); setTotal(result.total);
    } catch (cause) { setError(errText(cause)); }
    finally { setLoading(false); }
  }, [current, page, search, format, questionType, workflowStatus, archiveStatus, role, lecturerViewMode, semesterFilter, currentSemesterId]);

  useEffect(() => { const timer = window.setTimeout(() => setSearch(query.trim()), 250); return () => window.clearTimeout(timer); }, [query]);
  useEffect(() => { const timer = window.setTimeout(() => setPage(1), 0); return () => window.clearTimeout(timer); }, [semesterFilter]);
  useEffect(() => {
    if (!current) return;
    let active = true;
    Promise.all([
      apiFetch<QuestionFormatGroup[]>("/api/v1/question-formats?subjectId=" + current.id),
      apiFetch<Unit[]>("/api/v1/units?subjectId=" + current.id),
      apiFetch<{ data: AudioAsset[] }>("/api/v1/audio-library?subjectId=" + current.id),
      apiFetch<{ data: ImageAsset[] }>("/api/v1/image-library?subjectId=" + current.id),
      apiFetch<{ data: QuestionTypeDefinition[] }>("/api/v1/question-type-definitions"),
      apiFetch<{ data: QuestionConfigurationRow[] }>("/api/v1/question-configurations?subjectId=" + current.id),
      apiFetch<AcademicSemester[]>("/api/v1/academic-semesters"),
    ]).then(([formats, subjectUnits, audioLibrary, imageLibrary, engineTypes, configurations, semesterRows]) => { if (active) { setCatalog(formats); setUnits(subjectUnits); setAudioAssets(audioLibrary.data); setImageAssets(imageLibrary.data); setQuestionTypes(engineTypes.data); setQuestionConfigurations(configurations.data.map(normalizeConfiguration)); setConfigSubjectId(current.id); setSemesters(sortSemestersNewestFirst(semesterRows)); } })
      .catch((cause) => { if (active) setError(errText(cause)); });
    return () => { active = false; };
  }, [current]);
  useEffect(() => {
    if (!current) return;
    let active = true;
    apiFetch<SubjectRubric[]>(`/api/v1/subjects/${current.id}/rubrics`)
      .then((items) => { if (active) { setRubrics(items); setRubricsLoadedForSubjectId(current.id); } })
      .catch(() => { if (active) { setRubrics([]); setRubricsLoadedForSubjectId(current.id); } });
    return () => { active = false; };
  }, [current]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    if (createOnly && !editor && !loading && activeConfigurations.length && currentSemester) startCreate();
  }, [createOnly, editor, loading, activeConfigurations.length, currentSemester?.id]);

  function configurationFor(code: string) { const definition = questionTypes.find((type) => type.code === code); return definition ? createSpeakingConfiguration(definition) : null; }
  function changeFormat(code: string) { setEditingType(null); setFormatCode(code); setQuestionConfiguration(configurationFor(code)); setEnginePrompts([]); const definition=questionTypes.find((item)=>item.code===code); setAuthoringData(definition ? defaultAuthoringData(definition.authoringFields ?? []) : {}); }
  function startCreate() {
    const config = activeConfigurations[0];
    if (!config || !currentSemester) return;
    setSelectedRubricId("");
    setPinnedConfiguration(null); setQuestionConfigurationId(String(config.id)); setEditingType(null); setFormatCode(""); setQuestionConfiguration(null); setEnginePrompts([]); setPromptPreview(""); setSelectedAudioUrl(""); setSelectedImageUrl(""); setSelectedVideoUrl("");
    const definition = configurationFieldsFor(config);
    setAuthoringData(defaultAuthoringData(definition)); setEditTab("content"); setEditor("new"); setError("");
  }
  function configurationFieldsFor(config: QuestionConfigurationRow | null) { return configurationAuthoringFields(config); }
  function changeConfiguration(id: string) {
    const config = activeConfigurations.find((item) => String(item.id) === id) ?? null;
    setPinnedConfiguration(null); setQuestionConfigurationId(id); setFormatCode(""); setEditingType(null); setQuestionConfiguration(null); setEnginePrompts([]); setPromptPreview(""); setSelectedAudioUrl(""); setSelectedImageUrl(""); setSelectedVideoUrl(""); setAuthoringData(defaultAuthoringData(configurationFieldsFor(config)));
  }
  function startEdit(row: BankQuestion) {
    setEditTab("content");
    setSelectedRubricId(row.data.rubricId ? String(row.data.rubricId) : "");
    const legacyConfig = row.data.question.questionConfiguration; const stored = row.data.question.authoringData ?? {};
    const snapshot = row.questionFormatSnapshot;
    const snapshotDefinition = snapshot.definition;
    const snapshotTypeDefinition = snapshot.questionType?.definition;
    if (row.questionConfigurationId && snapshot.kind === "QUESTION_CONFIGURATION" && snapshotDefinition && snapshotTypeDefinition) {
      const questionTypeCode = String(snapshotDefinition.questionType?.code ?? row.questionFormatCode);
      const pinned: QuestionConfigurationRow = { id: row.questionConfigurationId, code: questionTypeCode, name: snapshot.name ?? questionTypeCode, status: row.status, questionType: { id: Number(snapshotDefinition.questionType?.id ?? 0), code: questionTypeCode, name: questionTypeCode, implementationKey: snapshotDefinition.questionType?.implementationKey ?? null }, tags: [], version: { id: String(row.questionConfigurationVersionId ?? snapshot.configurationVersionId ?? ""), version: snapshotDefinition.version, definition: snapshotDefinition, questionTypeVersion: { version: snapshot.questionType?.version ?? 1, definition: snapshotTypeDefinition } } };
      setPinnedConfiguration(pinned); setQuestionConfigurationId(String(pinned.id)); setEditingType(null); setFormatCode(row.questionFormatCode); setQuestionConfiguration(null); setEnginePrompts(row.prompts ?? []); setPromptPreview(row.data.question.promptText ?? ""); setSelectedAudioUrl(row.data.question.audioUrl ?? ""); setSelectedImageUrl(row.data.question.imageUrl ?? ""); setSelectedVideoUrl(String(row.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? "")); setAuthoringData({ ...defaultAuthoringData(configurationAuthoringFields(pinned)), ...stored }); setEditor(row); setError(""); return;
    }
    const latestDefinition=questionTypes.find((item)=>item.code===row.questionFormatCode); const pinnedDefinition=row.questionFormatSnapshot.engineDefinition; const definition=pinnedDefinition?.code===row.questionFormatCode ? pinnedDefinition : latestDefinition;
    setPinnedConfiguration(null); setQuestionConfigurationId(""); setEditingType(definition ?? null); setFormatCode(row.questionFormatCode); setQuestionConfiguration(row.questionConfiguration ?? legacyConfig ?? (definition ? createSpeakingConfiguration(definition) : null)); setEnginePrompts(row.prompts ?? (legacyConfig as (SpeakingQuestionConfiguration & { prompts?: SpeakingPrompt[] }) | null)?.prompts ?? []); setPromptPreview(row.data.question.promptText ?? ""); setSelectedAudioUrl(row.data.question.audioUrl ?? ""); setSelectedImageUrl(row.data.question.imageUrl ?? ""); setSelectedVideoUrl(String(row.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? "")); setAuthoringData({...defaultAuthoringData(definition?.authoringFields ?? []),...stored,...(stored.prompt===undefined&&row.data.question.promptText?{prompt:row.data.question.promptText}:{}),...(stored.image===undefined&&row.data.question.imageUrl?{image:row.data.question.imageUrl}:{}),...(stored.audio===undefined&&row.data.question.audioUrl?{audio:row.data.question.audioUrl}:{})}); setEditor(row); setError("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || !editor || (configMode ? !selectedConfiguration : !formatCode || !selectedFormat)) return;
    if (editor === "new" && !orderedSemesters.some((semester) => String(semester.id) === selectedSemesterId)) { setError("Chọn học kỳ đang hoạt động trước khi lưu câu hỏi."); return; }
    if (editor === "new" && configSubjectId !== current.id) { setError("Đang tải cấu hình cho môn học này. Vui lòng đợi rồi thử lại."); return; }
    if (configMode && (!selectedConfiguration?.version || !configTypeDefinition)) { setError("Cấu hình này chưa có phiên bản schema hợp lệ để tạo câu hỏi."); return; }
    const form = new FormData(event.currentTarget);
    const authoringFields = removeAudioInapplicableFields(configMode ? configurationFields : selectedQuestionType?.authoringFields ?? [], selectedConfiguration?.version?.definition.response.mode ?? selectedFormat?.responseMode ?? "");
    const promptText = String(authoringData.prompt ?? "").trim() || firstAuthoringText(authoringFields, authoringData) || String(form.get("promptText") ?? "").trim();
    const authoringImageUrl = firstTypedValue(authoringFields, authoringData, "IMAGE") || selectedImageUrl;
    const authoringAudioUrl = firstTypedValue(authoringFields, authoringData, "AUDIO") || selectedAudioUrl;
    const authoringVideoUrl = firstTypedValue(authoringFields, authoringData, "VIDEO") || selectedVideoUrl;
      const answer = String(form.get("answer") ?? "").trim();
    const componentData: Record<string, string> = editor !== "new" && editor.questionFormatCode === formatCode ? { ...(editor.data.question.componentData ?? {}) } : {};
    for (const component of selectedFormat?.componentSchema ?? []) {
      const value = String(form.get(`componentData_${component.id}`) ?? "").trim();
      if (value) componentData[component.id] = value;
      else delete componentData[component.id];
    }
    const configuredResponseMode = selectedConfiguration?.version?.definition.response.mode;
    const responseMode = configMode
      ? (["AUDIO_RESPONSE", "READ_ALOUD", "LISTEN_AND_REPEAT", "MULTIPLE_RESPONSE_SEGMENTS", "SEQUENTIAL_RESPONSE", "AUDIO_RECORDING"].includes(configuredResponseMode ?? "") ? "SPEAK_ALOUD" : "WRITE")
      : selectedFormat!.responseMode;
    const question = {
      type: (editor === "new" ? "QUESTION" : editor.data.question.type) as ItemType,
      ...(!configMode ? { skillTag: String(form.get("skillTag") ?? selectedFormat!.primarySkill) as SkillTag } : {}),
      questionType: configMode ? selectedConfiguration!.questionType.code : formatCode,
      responseMode,
      promptText: promptText || null,
      imageUrl: authoringImageUrl || null,
      audioUrl: authoringAudioUrl || null,
      maxPoints: editor === "new"
        ? selectedConfiguration?.version?.definition.grading.maxPoints ?? 1
        : Number(editor.data.question.maxPoints),
      difficulty: String(form.get("difficulty") ?? "EASY") as Difficulty,
      cognitiveLevel: String(form.get("cognitiveLevel") ?? "RECOGNIZE") as CognitiveLevel,
      unitId: String(form.get("unitId") ?? "") ? Number(form.get("unitId")) : null,
      componentData: Object.keys(componentData).length ? componentData : null,
      authoringData,
      ...(!configMode && selectedQuestionType && questionConfiguration ? { questionConfiguration: { ...questionConfiguration, responseTimeSec: Number(form.get("engineResponseTimeSec") ?? questionConfiguration.responseTimeSec), preparationTimeSec: Number(form.get("enginePreparationTimeSec") ?? questionConfiguration.preparationTimeSec) } } : {}),
    };
    const promptsToSave = enginePrompts.length ? enginePrompts : authoringPromptRows(authoringFields,authoringData);
    if (authoringFields.length) {
      const authoringError = validateQuestionAuthoringFields(authoringFields, authoringData);
      if (authoringError) { setError(authoringError); return; }
    }
    if (!configMode && selectedQuestionType && question.questionConfiguration) { const configError = validateSpeakingConfiguration(selectedQuestionType, question.questionConfiguration, promptsToSave); if (configError) { setError(configError); return; } }
    if (!configMode && (selectedFormat?.mediaConfig?.image?.required || selectedFormat?.requiresImage) && !question.imageUrl) { setError("Dạng câu hỏi này yêu cầu ảnh. Hãy chọn ảnh từ thư viện môn học trước khi lưu."); return; }
    const hasAudio = Boolean(question.audioUrl || (editor !== "new" && (editor.data.hostStimulus?.audioUrl || editor.data.stimuli?.some((stimulus) => stimulus.audioUrl))));
    if (!configMode && (selectedFormat?.mediaConfig?.audio?.required || selectedFormat?.requiresAudio) && !hasAudio) { setError("This question format requires audio."); return; }
    if (configMode && configTypeDefinition?.validation.requiredStimulus.includes("IMAGE") && !question.imageUrl) { setError("This configuration requires an image stimulus."); return; }
    if (configMode && configTypeDefinition?.validation.requiredStimulus.includes("AUDIO") && !hasAudio) { setError("This configuration requires an audio stimulus."); return; }
    const existingAnswerKeys = editor === "new" ? [] : editor.data.answerKeys;
    const answerKeys = answer
      ? [{ ...(existingAnswerKeys[0] ?? {}), fullMarkAnswer: answer, acceptedVariants: String(form.get("variants") ?? "").split("\n").map((item) => item.trim()).filter(Boolean) }, ...existingAnswerKeys.slice(1)]
      : existingAnswerKeys;
    const oldImageUrl = editor === "new" ? null : editor.data.question.imageUrl ?? null;
    const oldAudioUrl = editor === "new" ? null : editor.data.question.audioUrl ?? null;
    const oldVideoUrl = editor === "new" ? null : editor.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? null;
    const stimuli = (editor === "new" ? [] : editor.data.stimuli ?? []).filter((stimulus) => stimulus.imageUrl !== oldImageUrl && stimulus.audioUrl !== oldAudioUrl && stimulus.videoUrl !== oldVideoUrl && !(typeof stimulus.title === "string" && stimulus.title.startsWith("dynamic-authoring:")));
    let stimulusOrder = stimuli.reduce((maximum, stimulus) => Math.max(maximum, Number(stimulus.orderNo) || 0), 0) + 1;
    for (const stimulus of authoringPromptStimuli(authoringFields, authoringData)) stimuli.push({ orderNo: stimulusOrder++, ...stimulus });
    if (authoringImageUrl) stimuli.push({ orderNo: stimulusOrder++, type: "IMAGE", title: "Picture stimulus", content: null, imageUrl: authoringImageUrl });
    if (authoringAudioUrl) stimuli.push({ orderNo: stimulusOrder++, type: "AUDIO", title: "Audio stimulus", content: null, audioUrl: authoringAudioUrl });
    if (authoringVideoUrl) stimuli.push({ orderNo: stimulusOrder, type: "VIDEO", title: "Video stimulus", content: null, videoUrl: authoringVideoUrl });
    const body = {
      ...(editor === "new" ? { subjectId: current.id } : {}),
      ...(editor === "new" ? { semesterId: Number(selectedSemesterId) } : {}),
      ...(configMode ? { questionConfigurationId: selectedConfiguration!.id } : { questionFormatCode: formatCode }), question,
      rubricId: selectedRubricId ? Number(selectedRubricId) : null,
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
      setEditor(null); setNotice(editor === "new" ? "Đã lưu câu hỏi ở trạng thái bản nháp." : editor.workflowStatus === "APPROVED" ? "Đã cập nhật câu hỏi. Câu hỏi chuyển về bản nháp và cần gửi duyệt lại." : "Đã cập nhật câu hỏi.");
      if (createOnly && editor === "new") { router.push("/questions"); return; }
      await load();
    } catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }
  function moveCreateStep(nextIndex: number) {
    const boundedIndex = Math.max(0, Math.min(createSteps.length - 1, nextIndex));
    setError("");
    setCreateStep(createSteps[boundedIndex].id);
  }
  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    if (createOnly) {
      const invalidControl = createFormRef.current?.querySelector<HTMLElement>(":invalid");
      if (invalidControl) {
        const invalidStep = invalidControl.closest<HTMLElement>("[data-create-step]")?.dataset.createStep as CreateStep | undefined;
        if (invalidStep) setCreateStep(invalidStep);
        event.preventDefault();
        requestAnimationFrame(() => (invalidControl as HTMLInputElement).reportValidity?.());
        return;
      }
    }
    void save(event);
  }
  function advanceCreateStep() {
    if (createStep === "content" && (configMode ? !selectedConfiguration : !formatCode)) {
      setError("Hãy chọn loại câu hỏi trước khi tiếp tục.");
      return;
    }
    const panel = createFormRef.current?.querySelector<HTMLElement>(`[data-create-step="${createStep}"]`);
    const invalidControl = panel?.querySelector<HTMLElement>(":invalid");
    if (invalidControl) {
      (invalidControl as HTMLInputElement).reportValidity?.();
      return;
    }
    moveCreateStep(createStepIndex + 1);
  }
  async function remove(row: BankQuestion) {
    if (!window.confirm("Xóa câu hỏi khỏi kho? Câu đã sao chép vào đề vẫn được giữ.")) return;
    setBusy(true); setError("");
    try { await apiFetch("/api/v1/question-bank/" + row.id, { method: "DELETE" }); setDetail(null); setNotice("Đã xóa câu hỏi khỏi kho."); await load(); }
    catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }
  async function archiveAction(row: BankQuestion) {
    const restoring = Boolean(row.archivedAt);
    setBusy(true); setError("");
    try {
      await apiFetch(`/api/v1/question-bank/${row.id}/${restoring ? "restore" : "archive"}`, { method: "POST" });
      setDetail(null);
      setNotice(restoring ? "Đã khôi phục câu hỏi vào kho." : "Đã archive câu hỏi. Giảng viên sẽ không còn thấy câu này và không thể thêm vào đề mới.");
      await load();
    } catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }
  async function reviewAction(row: BankQuestion, action: "submit" | "approve" | "reject", reason = ""): Promise<boolean> {
    setBusy(true); setError("");
    try {
      await apiFetch(`/api/v1/question-bank/${row.id}/${action}`, {
        method: "POST",
        ...(action === "reject" ? { body: JSON.stringify({ reason: reason.trim() }) } : {}),
      });
      if (role === "ADMIN" || role === "MANAGER") {
        setPendingReviewCount((count) => Math.max(0, count + (action === "submit" ? 1 : -1)));
      }
      if (action === "approve" || action === "reject") setDetail(null);
      setNotice(action === "submit" ? "Đã gửi câu hỏi chờ quản lý duyệt." : action === "approve" ? "Đã phê duyệt câu hỏi." : "Đã từ chối câu hỏi.");
      await load();
      return true;
    } catch (cause) { setError(errText(cause)); return false; }
    finally { setBusy(false); }
  }

  const detailQuestion = detail?.data.question;
  const detailStimuli = detail?.data.stimuli ?? [];
  const detailAudioUrl = detailQuestion?.audioUrl || detail?.data.hostStimulus?.audioUrl || detailStimuli.find((stimulus) => typeof stimulus.audioUrl === "string")?.audioUrl;
  const detailImageUrl = detailQuestion?.imageUrl || detailStimuli.find((stimulus) => typeof stimulus.imageUrl === "string")?.imageUrl as string | undefined;
  const detailVideoStimulus = detailStimuli.find((stimulus) => typeof stimulus.videoUrl === "string");
  const detailVideoUrl = typeof detailVideoStimulus?.videoUrl === "string" ? detailVideoStimulus.videoUrl : undefined;
  const canEditDetail = Boolean(detail && (role === "ADMIN" || role === "MANAGER" || (role === "LECTURER" && lecturerViewMode === "mine" && detail.createdBy?.id === accountId)));

  const editFooter = (
    <footer className={`${styles.editorFooter} ${styles.editDrawerFooter}`}><span>{configMode ? selectedConfiguration?.version?.definition.response.mode : selectedFormat?.responseMode === "SPEAK_ALOUD" ? "Trả lời bằng lời nói" : "Trả lời bằng văn bản"}</span><button type="button" className="secondary-button" onClick={() => setEditor(null)} disabled={busy}>Hủy</button>{editTab !== "content" && <button type="button" className="secondary-button" onClick={() => setEditTab(editTab === "setup" ? "content" : editTab === "media" ? "setup" : "media")} disabled={busy}>Quay lại</button>}{editTab !== "grading" ? <button type="button" className="primary-button" onClick={() => setEditTab(editTab === "content" ? "setup" : editTab === "setup" ? "media" : "grading")} disabled={busy}>Tiếp theo</button> : <button type="submit" className="primary-button" disabled={busy || (configMode ? !selectedConfiguration : !formatCode)}>{busy ? <><LoaderCircle size={14} />Đang lưu</> : <><Plus size={14} />Lưu câu hỏi</>}</button>}</footer>
  );

  return <WorkspacePageFrame active="questions" title="Kho câu hỏi" hideSemesterSelector={!createOnly}>{() => <div className={`content-wrap ${styles.page}`}>
      {!createOnly && <section className={`builder-heading ${styles.heading}`}><div><div className="eyebrow"><span className="eyebrow-dot" />NGÂN HÀNG CÂU HỎI <span className={styles.headingSubject}>{current?.code ?? ""}</span></div><h1>Kho câu hỏi</h1><p>Quản lý câu hỏi dùng chung trong môn học, độc lập với Template và bộ đề.</p>{current && !loading && !activeConfigurations.length && <p>Môn học chưa có cấu hình đang hoạt động. <a href="/question-configurations">Hãy tạo cấu hình câu hỏi trước.</a></p>}</div><button className={`primary-button ${styles.createButton}`} onClick={() => { setCreateStep("content"); router.push("/questions/create"); }} disabled={!current || !activeConfigurations.length}><Plus size={16} />Tạo câu hỏi</button></section>}
    {notice && <div className="management-notice"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng"><X size={14} /></button></div>}
    {error && !editor && <div className="api-error" role="alert">{error}</div>}
    {!createOnly && <section className={`panel question-bank-panel ${styles.panel}`}><header className={`panel-heading ${styles.panelHeading}`}><div><div className={styles.panelTitleRow}><h2 className={styles.panelTitle}>Danh sách câu hỏi <span className="count-pill">{total}</span></h2>{(role === "ADMIN" || role === "MANAGER") && <button type="button" className={`${styles.reviewQueueButton}${workflowStatus === "SUBMITTED" ? ` ${styles.reviewQueueActive}` : ""}`} aria-pressed={workflowStatus === "SUBMITTED"} onClick={() => { setWorkflowStatus(workflowStatus === "SUBMITTED" ? "" : "SUBMITTED"); setPage(1); }}><ClipboardCheck size={14} /><span>{workflowStatus === "SUBMITTED" ? "Đang xem chờ duyệt" : "Chờ duyệt"}</span><b>{pendingReviewCount}</b></button>}</div><p className={styles.subjectName}>{current?.name ?? "Đang tải môn học"}</p></div><div className={`management-toolbar ${styles.filters}${role === "ADMIN" || role === "MANAGER" ? ` ${styles.filtersWithArchive}` : ""}${role === "LECTURER" && lecturerViewMode === "shared" ? ` ${styles.filtersSingleSearch}` : ""}`}>
      {!(role === "LECTURER" && lecturerViewMode === "shared") && <DropdownSelect ariaLabel="Lọc theo duyệt câu hỏi" value={workflowStatus} onChange={(value) => { setWorkflowStatus(value); setPage(1); }} options={[{ value: "", label: "Mọi trạng thái duyệt" }, { value: "DRAFT", label: "Bản nháp" }, { value: "SUBMITTED", label: "Chờ duyệt" }, { value: "APPROVED", label: "Đã phê duyệt" }, { value: "REJECTED", label: "Bị từ chối" }]} />}
       {(role === "ADMIN" || role === "MANAGER") && <DropdownSelect ariaLabel="Lọc câu hỏi đã archive" value={archiveStatus} onChange={(value) => { setArchiveStatus(value as "CURRENT" | "ARCHIVED" | "ALL"); setPage(1); }} options={[{ value: "CURRENT", label: "Đang trong kho" }, { value: "ARCHIVED", label: "Đã archive" }, { value: "ALL", label: "Tất cả câu hỏi" }]} />}
        <label className={`table-search ${styles.search}`}><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm nội dung hoặc mã Q_123..." aria-label="Tìm câu hỏi hoặc mã Q_number" /></label>
     </div></header>
    {role === "LECTURER" && <div className={styles.lecturerViewModes} role="group" aria-label="Chế độ xem kho câu hỏi"><span className={styles.lecturerViewLabel}>Phạm vi xem</span><div className={styles.lecturerViewSwitch}><button type="button" aria-pressed={lecturerViewMode === "mine"} className={lecturerViewMode === "mine" ? styles.lecturerViewActive : ""} onClick={() => { setLecturerViewMode("mine"); setWorkflowStatus(""); setPage(1); }}>Câu hỏi của tôi</button><button type="button" aria-pressed={lecturerViewMode === "shared"} className={lecturerViewMode === "shared" ? styles.lecturerViewActive : ""} onClick={() => { setLecturerViewMode("shared"); setWorkflowStatus(""); setPage(1); }}>Kho chung <small>Đã duyệt</small></button></div></div>}
    <div className={styles.semesterTabs} role="group" aria-label="Lọc câu hỏi theo học kỳ">
      <button type="button" aria-pressed={semesterFilter === "ALL"} className={`${styles.semesterTab}${semesterFilter === "ALL" ? ` ${styles.semesterTabActive}` : ""}`} onClick={() => { setLocalSemesterFilter("ALL"); setQuestionType(""); setFormat(""); setPage(1); }}>Tất cả học kỳ</button>
      {orderedSemesters.map((semester) => {
        const value = semester.id === currentSemesterId ? "CURRENT" : String(semester.id);
        const selected = semesterFilter === value || (semesterFilter === "CURRENT" && semester.id === currentSemesterId);
        return <button key={semester.id} type="button" aria-pressed={selected} className={`${styles.semesterTab}${selected ? ` ${styles.semesterTabActive}` : ""}`} onClick={() => { setLocalSemesterFilter(value); setQuestionType(""); setFormat(""); setPage(1); }}><span>{semester.name}</span><small>{semester.code}{semester.id === currentSemesterId ? " · Hiện tại" : ""}</small></button>;
      })}
    </div>
    <div className={styles.questionTypeTabs} role="group" aria-label="Lọc câu hỏi theo loại">
      <button type="button" aria-pressed={!questionType} className={`${styles.questionTypeTab}${!questionType ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setQuestionType(""); setFormat(""); setPage(1); }}>Tất cả loại</button>
      {types.map((type) => <button key={type.value} type="button" aria-pressed={questionType === type.value} className={`${styles.questionTypeTab}${questionType === type.value ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setQuestionType(type.value); setFormat(""); setPage(1); }}>{type.label}</button>)}
    </div>
    <div className={styles.subtypeTabs} role="group" aria-label="Lọc theo dạng câu hỏi con">
      <span className={styles.subtypeTabsLabel}>Dạng con</span>
      <button type="button" aria-pressed={!format} className={`${styles.questionTypeTab}${!format ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setFormat(""); setPage(1); }}>Tất cả dạng con</button>
      {subtypeOptions.map((item) => {
        const label = questionTypes.find((type) => type.code === item.value)?.name ?? item.format.label;
        return <button key={item.value} type="button" title={`${item.groupCode} · ${item.value}`} aria-pressed={format === item.value} className={`${styles.questionTypeTab}${format === item.value ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setFormat(item.value); setPage(1); }}>{label}</button>;
      })}
    </div>
    {loading ? <div className="builder-loading"><LoaderCircle size={19} />Đang tải kho câu hỏi…</div> : rows.length === 0 ? <div className="builder-empty"><FileQuestion size={23} /><b>{error ? "Không tải được dữ liệu" : role === "LECTURER" && lecturerViewMode === "shared" ? "Không tìm thấy câu hỏi phù hợp trong kho chung" : workflowStatus === "SUBMITTED" ? "Chưa có câu hỏi chờ duyệt" : "Kho môn học chưa có câu hỏi"}</b><span>{error || (role === "LECTURER" && lecturerViewMode === "shared" ? "Kho chung chỉ hiển thị câu hỏi đã được phê duyệt." : workflowStatus === "SUBMITTED" ? "Câu hỏi Giảng viên gửi duyệt sẽ xuất hiện tại đây." : "Tạo câu hỏi đầu tiên cho môn học này.")}</span></div> : <div className={styles.tableScroll}><table className={styles.questionTable}>
      <thead><tr><th>Mã</th><th>Câu hỏi</th><th>Dạng câu hỏi</th><th>Độ khó</th><th>Mức độ tư duy</th><th>Unit</th><th>Trạng thái</th></tr></thead>
      <tbody>{rows.map((row) => {
        const formatLabel = row.questionFormatSnapshot?.name ?? options.find((item) => item.value === row.questionFormatCode)?.label ?? row.questionFormatSnapshot?.label ?? row.questionFormatCode;
        const q = row.data.question;
        const unit = units.find((item) => item.id === q.unitId);
        const hasAudio = Boolean(q.audioUrl || row.data.hostStimulus?.audioUrl || row.data.stimuli?.some((stimulus) => stimulus.audioUrl));
        const typeLabel = types.find((item) => item.value === q.type)?.label ?? q.type;
        return <tr key={row.id}>
          <td className={styles.idCell}><code>Q_{row.id}</code></td>
          <td className={styles.promptCell}><button type="button" className={styles.promptOpenButton} onClick={() => setDetail(row)} aria-label={`Xem chi tiết câu hỏi #${row.id}`} title="Xem chi tiết câu hỏi"><Eye size={13} aria-hidden="true" /><span className={styles.prompt}>{row.promptText || "Câu hỏi chưa có nội dung."}</span></button><small>{typeLabel}{q.imageUrl ? " · Có ảnh" : ""}{hasAudio ? " · Có audio" : ""}{row.data.answerKeys[0]?.fullMarkAnswer ? " · Đáp án: " + row.data.answerKeys[0].fullMarkAnswer : ""}</small></td>
          <td><span className={styles.formatBadge}>{formatLabel}</span></td>
          <td><span className={`${styles.levelBadge} ${difficultyTone(q.difficulty)}`}>{difficultyLabel(q.difficulty)}</span></td>
          <td><span className={`${styles.levelBadge} ${cognitiveTone(q.cognitiveLevel)}`}>{cognitiveLevelLabel(q.cognitiveLevel)}</span></td>
          <td className={styles.unitCell}>{unit ? "U" + unit.unitNo + " · " + unit.unitName : "—"}</td>
          <td><span className={`${styles.statusBadge} ${styles["workflow" + (row.workflowStatus ?? "APPROVED")]}`} title={row.rejectionReason ?? undefined}><i />{workflowStatusLabels[row.workflowStatus ?? "APPROVED"]}{row.rejectionReason ? " · Lý do" : ""}</span></td>
        </tr>;
      })}</tbody>
    </table></div>}
    <footer className={styles.footer}><span>Trang {page} · {rows.length} / {total} câu</span><div className={styles.pagination}><button type="button" className={styles.pageButton} disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} aria-label="Trang trước"><ChevronLeft size={15} /></button><b aria-current="page">{page}</b><button type="button" className={styles.pageButton} disabled={page * limit >= total || loading} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></footer>
    </section>}
    {detail && detailQuestion && <Portal><div className={`modal-backdrop ${styles.questionDetailBackdrop}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDetail(null); }}><section className={styles.questionDetailDrawer} role="dialog" aria-modal="true" aria-labelledby="question-detail-title"><header className={styles.questionDetailHeader}><div><span className="modal-kicker">{current?.code ?? "KHO CÂU HỎI"} · CÂU HỎI #{detail.id}</span><h2 id="question-detail-title">Chi tiết câu hỏi</h2><span className={`${styles.statusBadge} ${styles["workflow" + detail.workflowStatus]}`}><i />{workflowStatusLabels[detail.workflowStatus]}</span></div><button type="button" className="icon-button" onClick={() => setDetail(null)} aria-label="Đóng chi tiết"><X size={18} /></button></header><div className={styles.questionDetailContent}><section><h3>Nội dung câu hỏi</h3><QuestionCandidatePreview questionTypeLabel={detail.questionFormatSnapshot?.name ?? detail.questionFormatSnapshot?.label ?? detail.questionFormatCode} prompt={detail.promptText ?? detailQuestion.promptText ?? ""} responseMode={audioResponseModes.has(detailQuestion.responseMode) ? "AUDIO" : "TEXT"} imageUrl={detailImageUrl || undefined} audioUrl={detailAudioUrl || undefined} videoUrl={detailVideoUrl} /></section><section><h3>Thông tin</h3><dl className={styles.questionDetailMeta}><div><dt>Dạng câu hỏi</dt><dd>{detail.questionFormatSnapshot?.name ?? detail.questionFormatSnapshot?.label ?? detail.questionFormatCode}</dd></div><div><dt>Loại</dt><dd>{types.find((item) => item.value === detailQuestion.type)?.label ?? detailQuestion.type}</dd></div><div><dt>Độ khó</dt><dd>{difficultyLabel(detailQuestion.difficulty)}</dd></div><div><dt>Mức độ tư duy</dt><dd>{cognitiveLevelLabel(detailQuestion.cognitiveLevel)}</dd></div><div><dt>Kỹ năng</dt><dd>{detailQuestion.skillTag ?? detail.skillTag ?? "—"}</dd></div><div><dt>Học kỳ</dt><dd>{detail.semester ? `${detail.semester.name} (${detail.semester.code})` : "Chưa gắn kỳ"}</dd></div><div><dt>Unit</dt><dd>{units.find((item) => item.id === detailQuestion.unitId)?.unitName ?? "—"}</dd></div><div><dt>Điểm tối đa</dt><dd>{detailQuestion.maxPoints}</dd></div></dl></section>{detail.data.answerKeys.length > 0 && <section><h3>Đáp án và hướng dẫn chấm</h3><div className={styles.questionDetailAnswers}>{detail.data.answerKeys.map((answer, index) => <article key={index}><b>Đáp án {index + 1}</b><p>{answer.fullMarkAnswer || "Chưa có đáp án mẫu."}</p>{answer.acceptedVariants?.length ? <small>Đáp án tương đương: {answer.acceptedVariants.join(" · ")}</small> : null}{answer.notes && <small>{answer.notes}</small>}</article>)}</div></section>}</div>{(role === "ADMIN" || role === "MANAGER") && <section className={styles.questionArchivePanel}><div><b>{detail.archivedAt ? "Câu hỏi đang được archive" : "Trạng thái lưu trữ"}</b><small>{detail.archivedAt ? "Câu hỏi đã ẩn khỏi Giảng viên và không thể thêm vào đề mới." : "Archive sẽ ẩn câu hỏi khỏi Giảng viên và danh sách chọn vào đề mới."}</small></div><button type="button" className="secondary-button" onClick={() => void archiveAction(detail)} disabled={busy}>{detail.archivedAt ? "Khôi phục câu hỏi" : "Archive câu hỏi"}</button></section>}<footer className={styles.questionDetailFooter}><button type="button" className="secondary-button" onClick={() => setDetail(null)} disabled={busy}>Đóng</button>{(role === "ADMIN" || role === "MANAGER") && detail.workflowStatus === "SUBMITTED" ? <><button type="button" className="secondary-button" onClick={() => { setRejecting(detail); setRejectionReason(""); setError(""); }} disabled={busy}>Từ chối</button><button type="button" className="primary-button" onClick={() => void reviewAction(detail, "approve")} disabled={busy}>{busy ? <><LoaderCircle size={14} /> Đang xử lý</> : <><Check size={14} /> Phê duyệt</>}</button></> : <>{detail.workflowStatus !== "SUBMITTED" && canEditDetail && <button type="button" className="secondary-button" onClick={() => { setDetail(null); startEdit(detail); }} disabled={busy}><Pencil size={14} /> Chỉnh sửa</button>}{canEditDetail && detail.workflowStatus === "DRAFT" && <button type="button" className="secondary-button" onClick={() => void reviewAction(detail, "submit")} disabled={busy}><ClipboardCheck size={14} /> Gửi duyệt</button>}{canEditDetail && (detail.workflowStatus === "DRAFT" || detail.workflowStatus === "REJECTED") && <button type="button" className={`secondary-button ${styles.questionDetailDelete}`} onClick={() => void remove(detail)} disabled={busy}><Trash2 size={14} /> Xóa</button>}</>}</footer></section></div></Portal>}
    {rejecting && <Portal><div className={`modal-backdrop ${styles.rejectDialogBackdrop}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setRejecting(null); }}><section className={styles.rejectDialog} role="alertdialog" aria-modal="true" aria-labelledby="reject-question-title" aria-describedby="reject-question-description"><header><div><span className="modal-kicker">XÁC NHẬN TỪ CHỐI</span><h2 id="reject-question-title">Từ chối câu hỏi #{rejecting.id}?</h2></div><button type="button" className="icon-button" aria-label="Đóng" onClick={() => setRejecting(null)} disabled={busy}><X size={17} /></button></header><p id="reject-question-description">Câu hỏi sẽ được chuyển về trạng thái bị từ chối. Bạn có thể ghi lý do để người tạo biết cần chỉnh sửa nội dung nào.</p><label>Lý do từ chối <span>(không bắt buộc)</span><textarea rows={4} maxLength={1000} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Nhập lý do từ chối..." autoFocus /></label>{error && <div className="api-error" role="alert">{error}</div>}<footer><button type="button" className="secondary-button" onClick={() => setRejecting(null)} disabled={busy}>Hủy</button><button type="button" className={`secondary-button ${styles.rejectConfirmButton}`} disabled={busy} onClick={async () => { if (await reviewAction(rejecting, "reject", rejectionReason)) { setRejecting(null); setRejectionReason(""); } }}>{busy ? <><LoaderCircle size={14} /> Đang xử lý</> : "Xác nhận từ chối"}</button></footer></section></div></Portal>}
    {editor && <Portal inline={createOnly}><div className={`${createOnly ? "" : "modal-backdrop"} ${styles.editDrawerBackdrop} ${createOnly ? styles.createPageBackdrop : ""}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { if (createOnly) router.push("/questions"); else setEditor(null); } }}><section className={`question-modal ${styles.editDrawer} ${createOnly ? styles.createPageDialog : ""}`} role="dialog" aria-modal="true" aria-labelledby="bank-editor-title"><header className={`modal-header ${styles.editDrawerHeader}`}><div><span className="modal-kicker">KHO MÔN HỌC{current?.code ? ` · ${current.code}` : ""}</span><h2 id="bank-editor-title">{editor === "new" ? "Tạo câu hỏi" : "Cập nhật câu hỏi"}</h2><p>{editor === "new" ? "Tạo câu hỏi qua 3 bước ngắn, các trường sẽ thay đổi theo loại câu hỏi." : `Câu hỏi #${editor.id} · ${configMode ? selectedConfiguration?.name ?? "Dạng câu hỏi" : selectedFormat?.label ?? formatCode}`}</p></div><button className="icon-button" onClick={() => createOnly ? router.push("/questions") : setEditor(null)} disabled={busy} aria-label="Đóng"><X size={17} /></button></header>
      {error && <div className={`api-error ${editor !== "new" ? styles.editDrawerError : ""}`} role="alert">{error}</div>}
      {createOnly && <nav className={styles.createStepper} aria-label="Các bước tạo câu hỏi">
        <div className={styles.createProgressTrack} aria-hidden="true"><span style={{ width: `${(createStepIndex / (createSteps.length - 1)) * 100}%` }} /></div>
        {createSteps.map((step, index) => <button key={step.id} type="button" className={`${styles.createStep} ${createStep === step.id ? styles.createStepActive : ""} ${index < createStepIndex ? styles.createStepComplete : ""}`} aria-current={createStep === step.id ? "step" : undefined} onClick={() => moveCreateStep(index)}>
          <span className={styles.createStepNumber}>{index < createStepIndex ? <Check size={13} /> : index + 1}</span>
          <span className={styles.createStepText}><b>{step.title}</b><small>{index < createStepIndex ? "Hoàn tất" : createStep === step.id ? "Đang thực hiện" : "Chưa tới"}</small></span>
        </button>)}
      </nav>}
      {!createOnly && <nav className={styles.editTabs} role="tablist" aria-label="Nhóm thông tin câu hỏi">
        <button type="button" role="tab" aria-selected={editTab === "content"} className={editTab === "content" ? styles.editTabActive : ""} onClick={() => setEditTab("content")}><FileQuestion size={15} /><span>Nội dung</span></button>
        <button type="button" role="tab" aria-selected={editTab === "setup"} className={editTab === "setup" ? styles.editTabActive : ""} onClick={() => setEditTab("setup")}><Settings2 size={15} /><span>Thiết lập</span></button>
        <button type="button" role="tab" aria-selected={editTab === "media"} className={editTab === "media" ? styles.editTabActive : ""} onClick={() => setEditTab("media")}><FileImage size={15} /><span>Tư liệu</span></button>
        <button type="button" role="tab" aria-selected={editTab === "grading"} className={editTab === "grading" ? styles.editTabActive : ""} onClick={() => setEditTab("grading")}><ClipboardCheck size={15} /><span>Đáp án & chấm</span></button>
      </nav>}
    <form ref={createFormRef} noValidate={createOnly} id={createOnly ? "question-create-form" : undefined} className={`form-grid ${styles.editDrawerForm}`} onSubmit={handleFormSubmit}>
        {createOnly && <header className={`form-full ${styles.createStepHeading}`}><span>BƯỚC {createStepIndex + 1} / {createSteps.length}</span><h3 ref={createStepHeadingRef} tabIndex={-1}>{createSteps[createStepIndex].title}</h3><p>{createSteps[createStepIndex].description}</p></header>}
        <div data-create-step="content" className={`form-full ${styles.editTabPanel} ${styles.editContentPanel}`} role={createOnly ? undefined : "tabpanel"} hidden={createOnly ? createStep !== "content" : editTab !== "content"}>
        {editor !== "new" && <label>Học kỳ<input className={styles.readOnlyField} readOnly aria-readonly="true" value={editor.semester ? `${editor.semester.name} (${editor.semester.code})` : "Chưa gắn kỳ (dữ liệu cũ)"} /></label>}
        {editor === "new" && !pinnedConfiguration ? <section className={`form-full ${styles.typePicker}`}><div><b>Loại câu hỏi</b><small>Chọn loại để hiển thị đúng các trường cần nhập.</small></div><div className={styles.typePickerControl}><DropdownSelect ariaLabel="Loại câu hỏi" value={questionConfigurationId} onChange={changeConfiguration} options={visibleConfigurations.map((configuration) => ({ value: String(configuration.id), label: `${configuration.questionType.name} · ${configuration.name} · ${configuration.scope === "GLOBAL" ? "Dùng chung" : `Riêng: ${(configuration.subjects ?? []).map((subject) => subject.code).join(", ") || current?.code}`}` }))} placeholder="Chọn loại câu hỏi" />{selectedConfiguration && <div className={styles.typePickerSummary}><span>{selectedConfiguration.questionType.name}</span><small>{selectedConfiguration.name} · {audioResponseModes.has(selectedConfiguration.version?.definition.response.mode ?? "") ? "Trả lời bằng ghi âm" : "Trả lời bằng văn bản"}</small></div>}</div></section> : !configMode && <label className={`form-full ${styles.legacyTypePicker}`}>Loại câu hỏi<DropdownSelect ariaLabel="Loại câu hỏi" value={formatCode} onChange={changeFormat} options={allOptions.map(({ value, label }) => ({ value, label }))} placeholder="Chọn loại câu hỏi" /></label>}
        {contentAuthoringFields.length ? <section className={`form-full ${styles.dynamicDefinitionFields}`}><div><h3>{configMode ? "Trường theo dạng câu hỏi" : "Trường theo định nghĩa cũ"}</h3><p>{configMode ? selectedConfiguration?.name : selectedQuestionType?.name}</p></div><DynamicAuthoringFields fields={contentAuthoringFields} value={authoringData} onChange={(value) => { setAuthoringData(value); setPromptPreview(firstAuthoringText(contentAuthoringFields,value)); setSelectedImageUrl(firstTypedValue(contentAuthoringFields,value,"IMAGE")); setSelectedAudioUrl(firstTypedValue(contentAuthoringFields,value,"AUDIO")); setSelectedVideoUrl(firstTypedValue(contentAuthoringFields,value,"VIDEO")); }} /></section> : <label className="form-full">Nội dung câu hỏi<textarea name="promptText" rows={4} required value={promptPreview} onChange={(event) => setPromptPreview(event.target.value)} /></label>}
        {createOnly && <details className={`form-full ${styles.candidatePreview}`}><summary><span>Xem trước phía thí sinh</span><small>Kiểm tra nội dung và cách thí sinh sẽ trả lời</small></summary><QuestionCandidatePreview questionTypeLabel={selectedConfiguration?.questionType.name ?? selectedQuestionType?.name ?? selectedFormat?.label ?? "Loại câu hỏi"} prompt={promptPreview} responseMode={audioResponseModes.has(selectedConfiguration?.version?.definition.response.mode ?? selectedFormat?.responseMode ?? "") ? "AUDIO" : "TEXT"} imageUrl={selectedImageUrl || undefined} audioUrl={selectedAudioUrl || undefined} videoUrl={selectedVideoUrl || undefined} /></details>}
        </div>
        <div data-create-step="setup" className={`form-full ${styles.editTabPanel} ${createOnly ? styles.createSetupPanel : ""}`} role={createOnly ? undefined : "tabpanel"} hidden={createOnly ? createStep !== "setup" : editTab !== "setup"}>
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
        {!configMode && <label>Kỹ năng<DropdownSelect key={formatCode} ariaLabel="Kỹ năng" name="skillTag" defaultValue={editor === "new" || !skillOptions.some((item) => item.value === editor.skillTag) ? selectedFormat?.primarySkill ?? "READING" : editor.skillTag ?? "READING"} options={skillOptions} /></label>}
        <label>Unit<DropdownSelect ariaLabel="Unit" name="unitId" defaultValue={editor === "new" || !editor.data.question.unitId ? "" : String(editor.data.question.unitId)} options={[{ value: "", label: "Không gắn Unit" }, ...units.map((unit) => ({ value: String(unit.id), label: "U" + unit.unitNo + " · " + unit.unitName }))]} /></label>
        <label>Độ khó<DropdownSelect ariaLabel="Độ khó" name="difficulty" defaultValue={editor === "new" ? "EASY" : editor.data.question.difficulty ?? "EASY"} options={difficulty} /></label>
        <label>Mức độ tư duy<DropdownSelect ariaLabel="Mức độ tư duy" name="cognitiveLevel" defaultValue={editor === "new" ? "RECOGNIZE" : editor.data.question.cognitiveLevel ?? "RECOGNIZE"} options={cognitiveLevels} /></label>
        </div>
        {(createOnly ? hasImageResource || hasAudioResource || hasVideoResource : true) && <div data-create-step="grading" className={`form-full ${styles.editTabPanel}`} role={createOnly ? undefined : "tabpanel"} hidden={createOnly ? createStep !== "grading" : editTab !== "media"}>
        {createOnly && <div className={`form-full ${styles.formSectionHeading}`}><h3>Tư liệu đính kèm</h3><p>Chỉ thêm ảnh, audio hoặc video nếu loại câu hỏi cần.</p></div>}
        {createOnly && <section className={`form-full ${styles.resourceCenter}`}><div className={styles.resourceCenterIcon}><Upload size={20} /></div><div className={styles.resourceCenterCopy}><h4>Tư liệu môn học</h4><p>Chọn ảnh hoặc audio đã tải lên thư viện môn học. Tệp mới được quản lý tại thư viện tương ứng.</p></div><div className={styles.resourceCenterActions}><a className="secondary-button" href="/image-library"><FileImage size={14} />Thư viện ảnh</a><a className="secondary-button" href="/audio-library"><FileMusic size={14} />Thư viện audio</a></div></section>}
        {(selectedQuestionType?.stimuli.includes("IMAGE") || configTypeDefinition?.stimuli.includes("IMAGE") || selectedFormat?.mediaConfig?.image?.enabled) && <label className="form-full">Stimulus hình ảnh trong thư viện môn học<DropdownSelect matchTriggerWidth ariaLabel="Chọn ảnh từ thư viện môn học" value={selectedImageUrl} onChange={(url) => { setSelectedImageUrl(url); setAuthoringData((value) => ({ ...value, image: url })); }} options={[{ value: "", label: "Không gắn ảnh" }, ...imageAssets.filter((asset) => !asset.archivedAt || asset.url === selectedImageUrl).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedImageUrl && !imageAssets.some((asset) => asset.url === selectedImageUrl) ? [{ value: selectedImageUrl, label: "Ảnh hiện đang gắn (URL cũ)" }] : [])]} /><small>Stimulus hình ảnh dùng chung, không phụ thuộc riêng vào Question Type. <a href="/image-library">Mở thư viện ảnh</a> để tải ảnh lên trước.</small>{selectedImageUrl && <img src={selectedImageUrl} alt="Xem trước ảnh câu hỏi" style={{ display: "block", maxWidth: "100%", maxHeight: 180, objectFit: "contain", objectPosition: "left center", marginTop: 10, border: "1px solid #e2e8f0", borderRadius: 8, background: "#f8fafc" }} />}</label>}
        {(selectedQuestionType?.stimuli.includes("AUDIO") || configTypeDefinition?.stimuli.includes("AUDIO") || selectedFormat?.mediaConfig?.audio?.enabled) && <label className="form-full">Stimulus audio trong thư viện môn học<DropdownSelect matchTriggerWidth ariaLabel="Chọn audio từ thư viện môn học" value={selectedAudioUrl} onChange={(url) => { setSelectedAudioUrl(url); setAuthoringData((value) => ({ ...value, audio: url })); }} options={[{ value: "", label: "Không gắn audio" }, ...audioAssets.filter((asset) => !asset.archivedAt).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedAudioUrl && !audioAssets.some((asset) => asset.url === selectedAudioUrl) ? [{ value: selectedAudioUrl, label: "Audio hiện đang gắn" }] : [])]} /><small>Stimulus audio có thể được dùng bởi nhiều loại câu hỏi. <a href="/audio-library">Mở thư viện audio</a> để tải tệp lên trước.</small></label>}
        {(selectedQuestionType?.stimuli.includes("VIDEO") || configTypeDefinition?.stimuli.includes("VIDEO")) && <label className="form-full">Stimulus video<input type="url" value={selectedVideoUrl} onChange={(event) => setSelectedVideoUrl(event.target.value)} placeholder="https://.../stimulus.mp4" /><small>Dán URL video được lưu trong kho media; URL được đóng gói cùng đề thi.</small></label>}
        </div>}
        {createOnly && selectedAudioUrl && <div data-create-step="grading" className={`form-full ${styles.resourceFileCard}`} hidden={createStep !== "grading"}><span className={styles.resourceFileIcon}><FileMusic size={17} /></span><div><b>{audioAssets.find((asset) => asset.url === selectedAudioUrl)?.fileName ?? "Tệp audio đang gắn"}</b><small>Audio · Đã chọn từ thư viện môn học</small></div><audio controls preload="metadata" src={selectedAudioUrl} aria-label="Nghe thử audio đã chọn" /></div>}
        {createOnly && selectedVideoUrl && <div data-create-step="grading" className={`form-full ${styles.resourceFileCard}`} hidden={createStep !== "grading"}><span className={styles.resourceFileIcon}><FileImage size={17} /></span><div><b>Video đang gắn</b><small>Video · URL tài liệu câu hỏi</small></div><video controls preload="metadata" src={selectedVideoUrl} aria-label="Xem thử video đã chọn" /></div>}
        <div data-create-step="grading" className={`form-full ${styles.editTabPanel}`} role={createOnly ? undefined : "tabpanel"} hidden={createOnly ? createStep !== "grading" : editTab !== "grading"}>
        {createOnly && <div className={`form-full ${styles.formSectionHeading}`}><h3>Đáp án và chấm điểm</h3><p>Nhập đáp án mẫu hoặc hướng dẫn chấm cho người duyệt.</p></div>}
        {gradingAuthoringFields.length > 0 && <section className={`form-full ${styles.dynamicDefinitionFields}`}><div><h3>Đáp án theo cấu hình</h3><p>{configMode ? selectedConfiguration?.name : selectedQuestionType?.name}</p></div><DynamicAuthoringFields fields={gradingAuthoringFields} value={authoringData} onChange={setAuthoringData} /></section>}
        {needsRubric && <label className="form-full">Rubric chấm bài (tùy chọn)<DropdownSelect matchTriggerWidth ariaLabel="Rubric chấm bài" value={selectedRubricId} onChange={setSelectedRubricId} options={[{ value: "", label: rubricsLoading ? "Đang tải rubric…" : "Không dùng rubric" }, ...(selectedRubricId && !rubrics.some((rubric) => String(rubric.id) === selectedRubricId) ? [{ value: selectedRubricId, label: `Rubric #${selectedRubricId} không còn tồn tại` }] : []), ...rubrics.map((rubric) => ({ value: String(rubric.id), label: `${rubric.name} · ${rubric.criteria.length} tiêu chí` }))]} /><small>Chọn rubric của môn này để tham chiếu khi chấm câu hỏi nói hoặc tự luận.</small></label>}
        {!hasConfiguredAcceptedAnswers && <label className="form-full">Đáp án mẫu / hướng dẫn chấm<textarea name="answer" rows={3} defaultValue={editor === "new" ? "" : editor.data.answerKeys[0]?.fullMarkAnswer ?? ""} /></label>}
        {!hasConfiguredAcceptedAnswers && <label className="form-full">Đáp án tương đương<textarea name="variants" rows={2} defaultValue={editor === "new" ? "" : (editor.data.answerKeys[0]?.acceptedVariants ?? []).join("\n")} placeholder="Mỗi đáp án một dòng" /><small>Mỗi đáp án nhập trên một dòng riêng.</small></label>}
        {editor !== "new" && <label>Trạng thái<DropdownSelect ariaLabel="Trạng thái câu hỏi" name="status" defaultValue={editor.status} options={[{ value: "ACTIVE", label: "Đang sử dụng" }, { value: "INACTIVE", label: "Ngừng sử dụng" }]} /></label>}
        </div>
        {!createOnly && editFooter}
      </form>{createOnly && <Portal><footer className={`${styles.editorFooter} ${styles.editDrawerFooter} ${styles.createFormFooter}`}><span>{current?.code ?? "Kho môn học"} · Bước {createStepIndex + 1} / {createSteps.length}</span><button type="button" className="secondary-button" onClick={() => router.push("/questions")} disabled={busy}>Hủy</button>{createStepIndex > 0 && <button type="button" className="secondary-button" onClick={() => moveCreateStep(createStepIndex - 1)} disabled={busy}><ChevronLeft size={14} />Quay lại</button>}{createStepIndex < createSteps.length - 1 ? <button type="button" className="primary-button" onClick={advanceCreateStep} disabled={busy}>Tiếp theo<ChevronRight size={14} /></button> : <button type="submit" form="question-create-form" className="primary-button" disabled={busy || (configMode ? !selectedConfiguration : !formatCode)}>{busy ? <><LoaderCircle size={14} />Đang lưu</> : <><Plus size={14} />Tạo câu hỏi</>}</button>}</footer></Portal>}</section></div></Portal>}
    </div>}</WorkspacePageFrame>;
}
export default function IndependentQuestionBank({ createOnly = false }: { createOnly?: boolean } = {}) {
  const { current } = useSubjectWorkspace();
  return <BankPageContent key={current?.id ?? "no-subject"} current={current} createOnly={createOnly} />;
}
