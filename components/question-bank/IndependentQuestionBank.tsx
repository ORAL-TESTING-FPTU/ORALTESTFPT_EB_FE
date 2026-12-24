"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, FileQuestion, FileImage, FileMusic, LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import Portal from "@/components/exam/Portal";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DynamicAuthoringFields, { defaultAuthoringData } from "@/components/question-bank/DynamicAuthoringFields";
import ClozeAuthoringEditor from "@/components/question-bank/ClozeAuthoringEditor";
import QuestionCandidatePreview from "@/components/question-bank/QuestionCandidatePreview";
import { apiFetch } from "@/lib/api";
import { getSessionAccount } from "@/lib/session";
import type { ExamBuilderTemplate } from "@/lib/exam-builder";
import { isExamLocked } from "@/lib/exam-lifecycle";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import type { Subject } from "@/lib/subjects";
import type { QuestionFormatGroup, QuestionSkill } from "@/lib/question-formats";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";
import { createSpeakingConfiguration, validateQuestionAuthoringFields, validateSpeakingConfiguration, type QuestionAuthoringField, type QuestionTypeDefinition, type QuestionTypeDefinitionConfig, type SpeakingPrompt, type SpeakingQuestionConfiguration } from "@/lib/question-engine";
import type { CognitiveLevel, Difficulty, ItemType, SkillTag } from "@/lib/questions";
import styles from "./IndependentQuestionBank.module.css";

type BankQuestion = {
  id: number; createdAt?: string; updatedAt?: string; archivedAt?: string | null; semesterId: number | null; semester: Pick<AcademicSemester, "id" | "code" | "name" | "academicYear"> | null; questionFormatCode: string; questionFormatVersion: number; questionTypeCode?: string; workflowStatus: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED"; rejectionReason?: string | null; sourceExamFormId?: number | null; sourceExamFormNo?: string | null; sourceExamFormTitle?: string | null; sourceExamItemId?: number | null; createdBy?: { id: number; fullName: string; email: string } | null; questionConfigurationId?: number | null; questionConfigurationVersionId?: string | number | null; questionFormatSnapshot: { label?: string; name?: string; kind?: string; configurationId?: number; configurationVersionId?: string; definition?: QuestionConfigurationDefinition; questionType?: { version?: number; definition?: QuestionTypeDefinitionConfig }; engineDefinition?: QuestionTypeDefinition };
  questionConfiguration?: SpeakingQuestionConfiguration | null;
  prompts?: SpeakingPrompt[];
  skillTag: SkillTag | null; status: "ACTIVE" | "INACTIVE"; promptText: string | null;
  data: { rubricId?: number | null; cloIds?: number[]; question: { type: ItemType; skillTag?: SkillTag | null; responseMode: "WRITE" | "SPEAK_ALOUD"; promptText: string | null; imageUrl?: string | null; audioUrl?: string | null; maxPoints: number | string; difficulty: Difficulty | null; cognitiveLevel?: CognitiveLevel | null; unitId?: number | null; componentData?: Record<string, string> | null; authoringData?: Record<string, unknown> | null; questionConfiguration?: SpeakingQuestionConfiguration | null }; answerKeys: Array<{ fullMarkAnswer: string; acceptedVariants?: string[]; partialAnswer?: string | null; partialPoints?: number | string | null; notes?: string | null }>; hostStimulus?: { audioUrl?: string | null; [key: string]: unknown } | null; stimuli?: Array<{ audioUrl?: string | null; [key: string]: unknown }>; scoringRule?: Record<string, unknown> | null };
};
type BankResponse = { data: BankQuestion[]; total: number; page: number; limit: number };
const workflowStatusLabels = { DRAFT: "Bản nháp", SUBMITTED: "Chờ duyệt", APPROVED: "Đã phê duyệt", REJECTED: "Bị từ chối" } as const;
const audioResponseModes = new Set(["SPEAK_ALOUD", "AUDIO_RESPONSE", "READ_ALOUD", "LISTEN_AND_REPEAT", "MULTIPLE_RESPONSE_SEGMENTS", "SEQUENTIAL_RESPONSE", "AUDIO_RECORDING"]);
const textAttachmentTitle = "Đoạn văn đính kèm";

function isTextAttachment(stimulus: Record<string, unknown>) {
  return stimulus.type === "TEXT" && stimulus.title === textAttachmentTitle;
}
type AuthorResponseMode = "WRITE" | "SPEAK_ALOUD";
function defaultAuthorResponseMode(type: QuestionTypeDefinition | undefined): AuthorResponseMode {
  const modes = type?.response?.modes ?? [];
  return modes.includes("TEXT_RESPONSE") || !modes.some((mode) => audioResponseModes.has(mode)) ? "WRITE" : "SPEAK_ALOUD";
}
type Unit = { id: number; unitNo: number; unitName: string; cloIds?: number[] };
type Clo = { id: number; code: string; name: string };
type QuestionConfigurationDefinition = { version: number; questionType?: { id: number; code: string; versionId: string | number; implementationKey: string }; fields: Array<{ key: string; enabled: boolean; required?: boolean; defaultValue?: unknown; validation?: Record<string, unknown>; displayOrder?: number }>; response: { mode: string; responsePerPrompt?: boolean; segments?: string; preparationTimeSec?: number; responseTimeSec?: number }; behavior: Record<string, unknown>; grading: { maxPoints: number; strategy: string; partialCredit?: boolean }; tagIds: number[] };
type QuestionConfigurationRow = { id: number; scope?: "GLOBAL" | "SUBJECT"; subjectIds?: number[]; subjects?: Array<{ id: number; code: string; name: string }>; code: string; name: string; description?: string | null; status: string; questionType: { id: number; code: string; name: string; implementationKey: string | null; status?: string; runtimeSupported?: boolean }; tags: Array<{ tag: { id: number; code: string; name: string; color: string } } | { id: number; code: string; name: string; color: string }>; version: { id: string | number; version: number; definition: QuestionConfigurationDefinition; questionTypeVersion?: { version: number; definition?: QuestionTypeDefinitionConfig } } | null };
type AudioAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type ImageAsset = { id: number; url: string; fileName: string; archivedAt: string | null };
type Editor = BankQuestion | "new" | null;
type LecturerViewMode = "mine" | "shared";
type WizardStep = "content" | "setup" | "media" | "grading";
const wizardSteps: Array<{ key: WizardStep; label: string }> = [{ key: "content", label: "Nội dung" }, { key: "setup", label: "Thiết lập" }, { key: "media", label: "Tư liệu" }, { key: "grading", label: "Đáp án & chấm" }];
const types: Array<{ value: ItemType; label: string }> = [{ value: "QUESTION", label: "Câu hỏi" }, { value: "BLANK", label: "Điền từ" }, { value: "WRITING", label: "Bài viết" }, { value: "REPRODUCTION", label: "Tái hiện" }, { value: "ROLE_PLAY", label: "Đóng vai" }, { value: "FOLLOW_UP", label: "Phỏng vấn" }];
const skills: Array<{ value: SkillTag; label: string }> = [{ value: "READING", label: "Đọc" }, { value: "LISTENING", label: "Nghe" }, { value: "WRITING", label: "Viết" }, { value: "SPEAKING", label: "Nói" }, { value: "VOCABULARY", label: "Từ vựng" }, { value: "GRAMMAR", label: "Ngữ pháp" }, { value: "INTEGRATED", label: "Tích hợp" }];
const difficulty = [{ value: "EASY", label: "Dễ" }, { value: "AVERAGE", label: "Trung bình" }, { value: "CHALLENGING", label: "Khó" }, { value: "VERY_CHALLENGING", label: "Rất khó" }];
const cognitiveLevels = [{ value: "RECOGNIZE", label: "Nhận biết" }, { value: "UNDERSTAND", label: "Thông hiểu" }, { value: "APPLY", label: "Vận dụng" }, { value: "ADVANCED_APPLY", label: "Vận dụng cao" }];
const difficultyLabel = (value: Difficulty | null | undefined) => difficulty.find((option) => option.value === value)?.label ?? "—";
const cognitiveLevelLabel = (value: CognitiveLevel | null | undefined) => cognitiveLevels.find((option) => option.value === value)?.label ?? "—";
function formatQuestionTimestamp(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short", hour12: false });
}
const difficultyTone = (value: Difficulty | null | undefined) => value ? styles[`difficulty${value}`] : styles.levelUnset;
const cognitiveTone = (value: CognitiveLevel | null | undefined) => value ? styles[`cognitive${value}`] : styles.levelUnset;
type SubjectRubric = { id: number; name: string; description?: string | null; criteria: Array<{ id: string; name: string; maxPoints: number }> };
type PrivateRubricLevelDraft = { id: string; points: string; label: string; description: string };
type PrivateRubricCriterionDraft = { id: string; name: string; description: string; levels: PrivateRubricLevelDraft[] };
const privateRubricId = () => `private_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const newPrivateRubricCriterion = (): PrivateRubricCriterionDraft => ({
  id: privateRubricId(), name: "", description: "", levels: [
    { id: privateRubricId(), points: "0", label: "Chưa đạt", description: "Chưa thể hiện được năng lực theo tiêu chí." },
    { id: privateRubricId(), points: "2.5", label: "Đạt", description: "Đáp ứng yêu cầu của tiêu chí ở mức cơ bản." },
    { id: privateRubricId(), points: "5", label: "Tốt", description: "Đáp ứng tốt yêu cầu của tiêu chí." },
  ],
});
function privateRubricMaxPoints(criterion: PrivateRubricCriterionDraft) {
  return Math.max(0, ...criterion.levels.map((level) => Number(level.points) || 0));
}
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

type ExamQuestionTarget = { formId: number; sectionId: number; semesterId: number; allowedFormats: string[] };
type ExamDialogProps = { examSectionId?: number; examSemesterId?: number | null; standaloneAuthoringHref?: string; onExamQuestionCreated?: () => void; onExamDialogClose?: () => void };

function BankPageContent({ current, createOnly = false, examTarget, examSectionId = examTarget?.sectionId, examSemesterId = examTarget?.semesterId, standaloneAuthoringHref, onExamQuestionCreated, onExamDialogClose }: ExamDialogProps & { current: Subject | null; createOnly?: boolean; examTarget?: ExamQuestionTarget }) {
  const router = useRouter();
  const returnHref = examTarget ? `/exam-forms/${examTarget.formId}/configure` : "/questions";
  const [createFlow, setCreateFlow] = useState(createOnly || Boolean(examSectionId));
  const [catalog, setCatalog] = useState<QuestionFormatGroup[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [clos, setClos] = useState<Clo[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [selectedExtraCloIds, setSelectedExtraCloIds] = useState<string[]>([]);
  const [rubrics, setRubrics] = useState<SubjectRubric[]>([]);
  const [rubricsLoadedForSubjectId, setRubricsLoadedForSubjectId] = useState<number | null>(null);
  const [selectedRubricId, setSelectedRubricId] = useState("");
  const [privateRubricEnabled, setPrivateRubricEnabled] = useState(false);
  const [privateRubricName, setPrivateRubricName] = useState("");
  const [privateRubricCriteria, setPrivateRubricCriteria] = useState<PrivateRubricCriterionDraft[]>([]);
  function updatePrivateRubricCriterion(index: number, patch: Partial<PrivateRubricCriterionDraft>) {
    setPrivateRubricCriteria((current) => current.map((criterion, rowIndex) => rowIndex === index ? { ...criterion, ...patch } : criterion));
  }
  function updatePrivateRubricLevel(criterionIndex: number, levelIndex: number, patch: Partial<PrivateRubricLevelDraft>) {
    setPrivateRubricCriteria((current) => current.map((criterion, rowIndex) => rowIndex === criterionIndex
      ? { ...criterion, levels: criterion.levels.map((level, index) => index === levelIndex ? { ...level, ...patch } : level) }
      : criterion));
  }
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>([]);
  const [rows, setRows] = useState<BankQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("");
  const [workflowStatus, setWorkflowStatus] = useState("");
  const [archiveStatus, setArchiveStatus] = useState<"CURRENT" | "ARCHIVED" | "ALL">("CURRENT");
  const [role, setRole] = useState<"ADMIN" | "MANAGER" | "LECTURER" | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [lecturerViewMode, setLecturerViewMode] = useState<LecturerViewMode>("mine");
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [editor, setEditor] = useState<Editor>(null);
  const [detail, setDetail] = useState<BankQuestion | null>(null);
  const [rejecting, setRejecting] = useState<BankQuestion | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [editTab, setEditTab] = useState<WizardStep>("content");
  const [formatCode, setFormatCode] = useState("");
  const [authorResponseMode, setAuthorResponseMode] = useState<AuthorResponseMode>("WRITE");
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
  const [attachedText, setAttachedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => { void getSessionAccount().then((account) => { setRole(account.role); setAccountId(account.id); }).catch(() => { setRole(null); setAccountId(null); }); }, []);
  const limit = 25;
  const allOptions = useMemo(() => catalog.flatMap((group) => group.formats.map((item) => ({ groupCode: group.code, value: item.code, label: `${group.label} · ${questionTypes.find((type) => type.code === item.code)?.name ?? item.label}${item.status === "ACTIVE" && group.isActive ? "" : " · Ngừng hoạt động"}`, format: item, enabled: item.isActive && item.status === "ACTIVE" && group.isActive }))), [catalog, questionTypes]);
  const options = allOptions.filter((item) => item.enabled);
  const selectedFormat = allOptions.find((item) => item.value === formatCode)?.format;
  const selectedQuestionType = editingType?.code === formatCode ? editingType : questionTypes.find((type) => type.code === formatCode);
  const selectedConfiguration = pinnedConfiguration ?? questionConfigurations.find((configuration) => String(configuration.id) === questionConfigurationId) ?? null;
  const orderedSemesters = useMemo(() => sortSemestersNewestFirst(semesters.filter((semester) => semester.isActive)), [semesters]);
  const currentSemester = orderedSemesters.find((semester) => semester.isCurrent) ?? orderedSemesters[0] ?? null;
  const currentSemesterId = currentSemester?.id;
  const currentSubjectId = current?.id;
  useEffect(() => {
    if (createOnly || !currentSubjectId || (role !== "ADMIN" && role !== "MANAGER")) return;
    let active = true;
    const params = new URLSearchParams({ subjectId: String(currentSubjectId), page: "1", limit: "1", workflowStatus: "SUBMITTED" });
    void apiFetch<BankResponse>("/api/v1/question-bank?" + params)
      .then((result) => { if (active) setPendingReviewCount(result.total); })
      .catch(() => { if (active) setPendingReviewCount(0); });
    return () => { active = false; };
  }, [createOnly, currentSubjectId, role]);
  const selectedSemesterId = examSectionId ? String(examSemesterId ?? "") : String(currentSemesterId ?? "");
  const inheritedCloIds = units.find((unit) => String(unit.id) === selectedUnitId)?.cloIds ?? [];
  const activeTypes = useMemo(() => questionTypes.filter((type) => type.status === "ACTIVE" && Boolean(type.implementationKey)), [questionTypes]);
  const allowedFormats = examTarget?.allowedFormats;
  const authorableTypes = allowedFormats?.length ? activeTypes.filter((type) => allowedFormats.includes(type.code)) : activeTypes;
  const visibleConfigurations = examTarget ? questionConfigurations.filter((configuration) =>
    configuration.status === "ACTIVE" && configuration.questionType.status === "ACTIVE"
    && configuration.questionType.runtimeSupported && Boolean(configuration.questionType.implementationKey)
    && (!allowedFormats?.length || allowedFormats.includes(configuration.code) || allowedFormats.includes(configuration.questionType.code))) : [];
  const hasAuthoringOptions = Boolean(authorableTypes.length || visibleConfigurations.length);
  const configurationFields = configurationAuthoringFields(selectedConfiguration);
  const configMode = Boolean(selectedConfiguration && (editor === "new" ? examTarget : editor?.questionConfigurationId));
  const hasSelectedFormat = Boolean(configMode || selectedQuestionType);
  const isExistingQuestion = editor !== null && editor !== "new";
  const responseModeForFields = configMode ? selectedConfiguration?.version?.definition.response.mode ?? "" : authorResponseMode;
  const questionTypeCode = configMode ? selectedConfiguration?.questionType.code : selectedQuestionType?.code;
  const isClozeType = questionTypeCode === "CLOZE";
  const isEssayType = questionTypeCode === "ESSAY";
  const isAudioResponse = audioResponseModes.has(responseModeForFields);
  const authoringFields = removeAudioInapplicableFields(configMode ? configurationFields : selectedQuestionType?.authoringFields ?? [], responseModeForFields);
  const responseModeChoices = selectedQuestionType ? [
    ...(selectedQuestionType.response?.modes.includes("TEXT_RESPONSE") ? [{ value: "WRITE" as const, label: "Viết" }] : []),
    ...(selectedQuestionType.response?.modes.some((mode) => audioResponseModes.has(mode)) ? [{ value: "SPEAK_ALOUD" as const, label: "Thu âm" }] : []),
  ] : [];
  const gradingAuthoringKeys = new Set(["acceptedAnswers", "answers", "correctAnswer", "caseSensitive", "tolerance"]);
  const contentAuthoringFields = authoringFields.filter((field) => !gradingAuthoringKeys.has(field.key));
  const gradingAuthoringFields = authoringFields.filter((field) => gradingAuthoringKeys.has(field.key));
  const hasConfiguredAcceptedAnswers = gradingAuthoringFields.some((field) => field.key === "acceptedAnswers");
  const hasStructuredAnswer = isClozeType || gradingAuthoringFields.some((field) => ["answers", "correctAnswer"].includes(field.key));
  const configTypeDefinition = configurationTypeDefinition(selectedConfiguration);
  const allowedSkills = selectedFormat?.applicableSkills ?? [];
  const skillOptions = isEssayType
    ? skills.filter(({ value }) => value === "WRITING" || value === "SPEAKING")
    : selectedFormat ? skills.filter((item) => item.value === "VOCABULARY" || item.value === "GRAMMAR" ? allowedSkills.includes("GRAMMAR_VOCABULARY") : allowedSkills.includes(item.value as QuestionSkill)) : skills;
  const defaultSkill = isEssayType ? (isAudioResponse ? "SPEAKING" : "WRITING") : selectedFormat?.primarySkill ?? "READING";
  const storedSkill = isExistingQuestion && (!isEssayType || (editor.data.question.responseMode === "SPEAK_ALOUD") === isAudioResponse) ? editor.skillTag : null;
  const selectedSkill = skillOptions.find(({ value }) => value === storedSkill)?.value ?? defaultSkill;
  const needsRubric = selectedQuestionType ? selectedQuestionType.definition?.rubricPolicy === "REQUIRED" : selectedConfiguration?.version?.definition.grading.strategy === "MANUAL_RUBRIC";
  const allowsRubric = configMode || selectedQuestionType?.definition?.rubricPolicy !== "NOT_REQUIRED";
  const rubricsLoading = Boolean(current && rubricsLoadedForSubjectId !== current.id);
  const hasImageResource = Boolean(selectedQuestionType?.stimuli.includes("IMAGE") || configTypeDefinition?.stimuli.includes("IMAGE") || selectedFormat?.mediaConfig?.image?.enabled || (isExistingQuestion && selectedImageUrl));
  const hasAudioResource = Boolean(selectedQuestionType?.stimuli.includes("AUDIO") || configTypeDefinition?.stimuli.includes("AUDIO") || selectedFormat?.mediaConfig?.audio?.enabled || (isExistingQuestion && selectedAudioUrl));
  const hasVideoResource = Boolean(selectedQuestionType?.stimuli.includes("VIDEO") || configTypeDefinition?.stimuli.includes("VIDEO") || (isExistingQuestion && selectedVideoUrl));
  const load = useCallback(async () => {
    if (examTarget) { setLoading(false); return; }
    if (!current) { setRows([]); setTotal(0); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ subjectId: String(current.id), page: String(page), limit: String(limit) });
      if (role === "LECTURER" && lecturerViewMode === "shared") params.set("approvedOnly", "true");
      if (search) params.set("query", search);
      if (format) params.set("questionTypeCode", format);
      if (workflowStatus) params.set("workflowStatus", workflowStatus);
      if (role === "ADMIN" || role === "MANAGER") params.set("archiveStatus", archiveStatus);
      const result = await apiFetch<BankResponse>("/api/v1/question-bank?" + params);
      setRows(result.data); setTotal(result.total);
    } catch (cause) { setError(errText(cause)); }
    finally { setLoading(false); }
  }, [examTarget, current, page, search, format, workflowStatus, archiveStatus, role, lecturerViewMode]);

  useEffect(() => { const timer = window.setTimeout(() => setSearch(query.trim()), 250); return () => window.clearTimeout(timer); }, [query]);
  useEffect(() => {
    if (!current) return;
    let active = true;
    Promise.all([
      apiFetch<QuestionFormatGroup[]>("/api/v1/question-formats?subjectId=" + current.id),
      apiFetch<Unit[]>("/api/v1/units?subjectId=" + current.id),
      apiFetch<Clo[]>("/api/v1/topics?subjectId=" + current.id),
      apiFetch<{ data: AudioAsset[] }>("/api/v1/audio-library?subjectId=" + current.id),
      apiFetch<{ data: ImageAsset[] }>("/api/v1/image-library?subjectId=" + current.id),
      apiFetch<{ data: QuestionTypeDefinition[] }>("/api/v1/question-type-definitions"),
      examTarget
        ? apiFetch<{ data: QuestionConfigurationRow[] }>("/api/v1/question-configurations?subjectId=" + current.id)
        : Promise.resolve({ data: [] as QuestionConfigurationRow[] }),
      apiFetch<AcademicSemester[]>("/api/v1/academic-semesters"),
    ]).then(([formats, subjectUnits, subjectClos, audioLibrary, imageLibrary, engineTypes, configurations, semesterRows]) => { if (active) { setCatalog(formats); setUnits(subjectUnits); setClos(subjectClos); setAudioAssets(audioLibrary.data); setImageAssets(imageLibrary.data); setQuestionTypes(engineTypes.data); setQuestionConfigurations(configurations.data.map(normalizeConfiguration)); setConfigSubjectId(current.id); setSemesters(sortSemestersNewestFirst(semesterRows)); } })
      .catch((cause) => { if (active) setError(errText(cause)); });
    return () => { active = false; };
  }, [current, examTarget]);
  useEffect(() => {
    if (!current) return;
    let active = true;
    apiFetch<SubjectRubric[]>("/api/v1/rubrics")
      .then((items) => { if (active) { setRubrics(items); setRubricsLoadedForSubjectId(current.id); } })
      .catch(() => { if (active) { setRubrics([]); setRubricsLoadedForSubjectId(current.id); } });
    return () => { active = false; };
  }, [current]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  function configurationFor(code: string) { const definition = questionTypes.find((type) => type.code === code); return definition ? createSpeakingConfiguration(definition) : null; }
  function changeFormat(code: string) {
    setPinnedConfiguration(null);
    setQuestionConfigurationId("");
    setEditingType(null);
    setFormatCode(code);
    const definition = questionTypes.find((item) => item.code === code);
    setAuthorResponseMode(defaultAuthorResponseMode(definition));
    if (definition?.definition?.rubricPolicy !== "REQUIRED") {
      setSelectedRubricId("");
      setPrivateRubricEnabled(false);
      setPrivateRubricName("");
      setPrivateRubricCriteria([]);
    }
    setQuestionConfiguration(code !== "ESSAY" && definition?.response?.modes.some((mode) => audioResponseModes.has(mode)) ? configurationFor(code) : null);
    setEnginePrompts([]);
    setAuthoringData(definition ? defaultAuthoringData(definition.authoringFields ?? []) : {});
    setPromptPreview("");
    setSelectedAudioUrl("");
    setSelectedImageUrl("");
    setSelectedVideoUrl("");
  }
  function startCreate() {
    if (!hasAuthoringOptions || (!currentSemester && !examSectionId)) return;
    setSelectedRubricId(""); setPrivateRubricEnabled(false); setPrivateRubricName(""); setPrivateRubricCriteria([]); setSelectedUnitId(""); setSelectedExtraCloIds([]);
    setPinnedConfiguration(null); setQuestionConfigurationId(""); setEditingType(null); setFormatCode(""); setAuthorResponseMode("WRITE"); setQuestionConfiguration(null); setEnginePrompts([]); setPromptPreview(""); setSelectedAudioUrl(""); setSelectedImageUrl(""); setSelectedVideoUrl("");
    setAuthoringData({}); setEditTab("content"); setEditor("new"); setError("");
    setAttachedText("");
  }
  function closeCreateFlow() {
    if (createOnly) { router.push(returnHref); return; }
    if (examSectionId) { onExamDialogClose?.(); return; }
    setEditor(null); setCreateFlow(false); setError("");
  }
  useEffect(() => {
    if (!createFlow || editor || loading || !hasAuthoringOptions || (!currentSemester && !examSectionId)) return;
    const timer = window.setTimeout(() => startCreate(), 0);
    return () => window.clearTimeout(timer);
  }, [createFlow, editor, loading, hasAuthoringOptions, currentSemester?.id, examSectionId]);
  function changeConfiguration(id: string) {
    const configuration = visibleConfigurations.find((item) => String(item.id) === id);
    changeFormat("");
    setQuestionConfigurationId(id);
    setAuthoringData(defaultAuthoringData(configurationAuthoringFields(configuration ?? null)));
  }
  function startEdit(row: BankQuestion) {
    const textAttachment = row.data.stimuli?.find(isTextAttachment);
    setAttachedText(typeof textAttachment?.content === "string" ? textAttachment.content : "");
    setEditTab("content");
    setSelectedUnitId(row.data.question.unitId ? String(row.data.question.unitId) : "");
    const inherited = units.find((unit) => unit.id === row.data.question.unitId)?.cloIds ?? [];
    setSelectedExtraCloIds((row.data.cloIds ?? []).filter((id) => !inherited.includes(id)).map(String));
    setSelectedRubricId(row.data.rubricId ? String(row.data.rubricId) : "");
    setPrivateRubricEnabled(Boolean((row.data as typeof row.data & { privateRubric?: unknown }).privateRubric));
    const storedPrivate = (row.data as typeof row.data & { privateRubric?: { name?: string; criteria?: Array<{ id?: string; name?: string; description?: string; maxPoints?: number; levels?: Array<{ id?: string; points?: number; label?: string; description?: string }> }> } }).privateRubric;
    setPrivateRubricName(storedPrivate?.name ?? "");
    setPrivateRubricCriteria((storedPrivate?.criteria ?? []).map((criterion) => ({
      id: criterion.id ?? privateRubricId(), name: criterion.name ?? "", description: criterion.description ?? "",
      levels: (criterion.levels?.length ? criterion.levels : [
        { points: 0, label: "Chưa đạt", description: "Chưa thể hiện được năng lực theo tiêu chí." },
        { points: criterion.maxPoints ?? 1, label: "Đạt", description: "Đáp ứng yêu cầu của tiêu chí." },
      ]).map((level) => ({ id: level.id ?? privateRubricId(), points: String(level.points ?? 0), label: level.label ?? "", description: level.description ?? "" })),
    })));
    const legacyConfig = row.data.question.questionConfiguration; const stored = row.data.question.authoringData ?? {};
    const mediaStimuli = [row.data.hostStimulus, ...(row.data.stimuli ?? [])].filter((stimulus): stimulus is NonNullable<typeof stimulus> => Boolean(stimulus));
    const stimulusUrl = (type: "IMAGE" | "AUDIO" | "VIDEO", key: "imageUrl" | "audioUrl" | "videoUrl") => {
      const stimulus = mediaStimuli.find((item) => item.type === type && typeof item[key] === "string" && item[key]);
      return typeof stimulus?.[key] === "string" ? stimulus[key] as string : "";
    };
    const storedMediaUrl = (key: "image" | "audio" | "video") => typeof stored[key] === "string" ? stored[key] as string : "";
    const imageUrl = row.data.question.imageUrl || storedMediaUrl("image") || stimulusUrl("IMAGE", "imageUrl");
    const audioUrl = row.data.question.audioUrl || row.data.hostStimulus?.audioUrl || storedMediaUrl("audio") || stimulusUrl("AUDIO", "audioUrl");
    const videoUrl = storedMediaUrl("video") || stimulusUrl("VIDEO", "videoUrl");
    const snapshot = row.questionFormatSnapshot;
    const snapshotDefinition = snapshot.definition;
    const snapshotTypeDefinition = snapshot.questionType?.definition;
    if (row.questionConfigurationId && snapshot.kind === "QUESTION_CONFIGURATION" && snapshotDefinition && snapshotTypeDefinition) {
      const questionTypeCode = String(snapshotDefinition.questionType?.code ?? row.questionFormatCode);
      const pinned: QuestionConfigurationRow = { id: row.questionConfigurationId, code: questionTypeCode, name: snapshot.name ?? questionTypeCode, status: row.status, questionType: { id: Number(snapshotDefinition.questionType?.id ?? 0), code: questionTypeCode, name: questionTypeCode, implementationKey: snapshotDefinition.questionType?.implementationKey ?? null }, tags: [], version: { id: String(row.questionConfigurationVersionId ?? snapshot.configurationVersionId ?? ""), version: snapshotDefinition.version, definition: snapshotDefinition, questionTypeVersion: { version: snapshot.questionType?.version ?? 1, definition: snapshotTypeDefinition } } };
      setPinnedConfiguration(pinned); setQuestionConfigurationId(String(pinned.id)); setEditingType(null); setFormatCode(row.questionFormatCode); setAuthorResponseMode(row.data.question.responseMode); setQuestionConfiguration(null); setEnginePrompts(row.prompts ?? []); setPromptPreview(row.data.question.promptText ?? ""); setSelectedAudioUrl(audioUrl); setSelectedImageUrl(imageUrl); setSelectedVideoUrl(videoUrl); setAuthoringData({ ...defaultAuthoringData(configurationAuthoringFields(pinned)), ...stored, image: stored.image ?? imageUrl, audio: stored.audio ?? audioUrl, video: stored.video ?? videoUrl }); setEditor(row); setError(""); return;
    }
    const latestDefinition=questionTypes.find((item)=>item.code===row.questionFormatCode); const pinnedDefinition=row.questionFormatSnapshot.engineDefinition; const definition=pinnedDefinition?.code===row.questionFormatCode ? pinnedDefinition : latestDefinition;
    setPinnedConfiguration(null); setQuestionConfigurationId(""); setEditingType(definition ?? null); setFormatCode(row.questionFormatCode); setAuthorResponseMode(row.data.question.responseMode); setQuestionConfiguration(row.questionConfiguration ?? legacyConfig ?? (definition ? createSpeakingConfiguration(definition) : null)); setEnginePrompts(row.prompts ?? (legacyConfig as (SpeakingQuestionConfiguration & { prompts?: SpeakingPrompt[] }) | null)?.prompts ?? []); setPromptPreview(row.data.question.promptText ?? ""); setSelectedAudioUrl(audioUrl); setSelectedImageUrl(imageUrl); setSelectedVideoUrl(videoUrl); setAuthoringData({...defaultAuthoringData(definition?.authoringFields ?? []),...stored,...(stored.prompt===undefined&&row.data.question.promptText?{prompt:row.data.question.promptText}:{}),...(stored.image===undefined&&imageUrl?{image:imageUrl}:{}),...(stored.audio===undefined&&audioUrl?{audio:audioUrl}:{}),...(stored.video===undefined&&videoUrl?{video:videoUrl}:{})}); setEditor(row); setError("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || !editor || (configMode ? !selectedConfiguration : !formatCode || !selectedQuestionType)) return;
    if (editor === "new" && !examTarget && !orderedSemesters.some((semester) => String(semester.id) === selectedSemesterId)) { setError("Chọn học kỳ đang hoạt động trước khi lưu câu hỏi."); return; }
    if (editor === "new" && configSubjectId !== current.id) { setError("Đang tải cấu hình cho môn học này. Vui lòng đợi rồi thử lại."); return; }
    if (configMode && (!selectedConfiguration?.version || !configTypeDefinition)) { setError("Cấu hình này chưa có phiên bản schema hợp lệ để tạo câu hỏi."); return; }
    const form = new FormData(event.currentTarget);
    const privateRubricCriteriaPayload = privateRubricCriteria.map((criterion) => ({
      id: criterion.id,
      name: criterion.name.trim(),
      description: criterion.description.trim(),
      maxPoints: privateRubricMaxPoints(criterion),
      levels: criterion.levels.map((level) => ({ id: level.id, points: Number(level.points), label: level.label.trim(), description: level.description.trim() })),
    }));
    const privateRubric = allowsRubric && privateRubricEnabled ? { name: privateRubricName.trim(), description: "Rubric riêng của câu hỏi; không xuất hiện trong thư viện dùng chung.", criteria: privateRubricCriteriaPayload } : null;
    if (privateRubric) {
      const invalidCriterion = privateRubricCriteriaPayload.find((criterion, index) => !criterion.name || criterion.maxPoints <= 0 || criterion.maxPoints > 999.99 || criterion.levels.length < 2 || criterion.levels.length > 10
        || privateRubricCriteria[index].levels.some((level) => !level.points.trim())
        || criterion.levels.some((level) => !Number.isFinite(level.points) || level.points < 0 || !level.label || !level.description)
        || new Set(criterion.levels.map((level) => level.points)).size !== criterion.levels.length
        || criterion.levels.some((level) => level.points > criterion.maxPoints));
      if (!privateRubric.name || !privateRubricCriteriaPayload.length || invalidCriterion) {
        setError("Rubric riêng cần có tên, tên tiêu chí và ít nhất hai mức điểm khác nhau; mỗi mức cần tên và mô tả. Điểm mức không được vượt điểm tối đa của tiêu chí.");
        return;
      }
    }
    if (needsRubric && !selectedRubricId && (!privateRubric || !privateRubric.name || privateRubric.criteria.length === 0)) { setError("Dạng câu hỏi này yêu cầu chọn rubric dùng chung hoặc tạo rubric riêng cho câu hỏi."); return; }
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
    const responseMode = !isClozeType && isAudioResponse ? "SPEAK_ALOUD" as const : "WRITE" as const;
    const { wordLimit, ...authoringDataWithoutWordLimit } = authoringData;
    const savedAuthoringData = isEssayType && isAudioResponse && wordLimit !== undefined ? authoringDataWithoutWordLimit : authoringData;
    const question = {
      type: (isClozeType ? "BLANK" : editor === "new" ? "QUESTION" : editor.data.question.type) as ItemType,
      ...(!configMode || isEssayType ? { skillTag: String(form.get("skillTag") ?? selectedSkill) as SkillTag } : {}),
      questionType: configMode ? selectedConfiguration!.questionType.code : formatCode,
      responseMode,
      promptText: promptText || null,
      imageUrl: authoringImageUrl || null,
      audioUrl: authoringAudioUrl || null,
      maxPoints: isClozeType
        ? (Array.isArray(authoringData.gaps) ? authoringData.gaps as Array<Record<string, unknown>> : []).reduce((sum, gap) => sum + Number(gap.points || 0), 0)
        : editor === "new" ? selectedConfiguration?.version?.definition.grading.maxPoints ?? 1 : Number(editor.data.question.maxPoints),
      difficulty: String(form.get("difficulty") ?? "EASY") as Difficulty,
      cognitiveLevel: String(form.get("cognitiveLevel") ?? "RECOGNIZE") as CognitiveLevel,
      unitId: String(form.get("unitId") ?? "") ? Number(form.get("unitId")) : null,
      componentData: Object.keys(componentData).length ? componentData : null,
      authoringData: savedAuthoringData,
      ...(!configMode && !isEssayType && selectedQuestionType && questionConfiguration && responseMode === "SPEAK_ALOUD" ? { questionConfiguration } : {}),
    };
    const promptsToSave = enginePrompts.length ? enginePrompts : authoringPromptRows(authoringFields,authoringData);
    if (authoringFields.length) {
      const authoringError = validateQuestionAuthoringFields(authoringFields, savedAuthoringData);
      if (authoringError) { setError(authoringError); return; }
    }
    if (isClozeType) {
      const gaps = Array.isArray(authoringData.gaps) ? authoringData.gaps as Array<Record<string, unknown>> : [];
      const markers = [...promptText.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((match) => Number(match[1]));
      const numbers = gaps.map((gap) => Number(gap.gapNo));
      if (gaps.length < 2 || new Set(markers).size !== markers.length || markers.length !== numbers.length || markers.some((number) => !numbers.includes(number)) || numbers.some((number) => !markers.includes(number))) { setError("Đoạn văn cần có dấu {{1}}, {{2}}... khớp với từng chỗ trống đã khai báo."); return; }
      const totalGapPoints = gaps.reduce((sum, gap) => sum + Number(gap.points || 0), 0);
      if (gaps.some((gap) => !String(gap.correctAnswer ?? "").trim() || !Number.isFinite(Number(gap.points)) || Number(gap.points) <= 0) || totalGapPoints <= 0) { setError("Mỗi chỗ trống cần có đáp án đúng và điểm lớn hơn 0."); return; }
    }
    if (!configMode && selectedQuestionType && question.questionConfiguration) { const configError = validateSpeakingConfiguration(selectedQuestionType, question.questionConfiguration, promptsToSave); if (configError) { setError(configError); return; } }
    if (!configMode && (selectedFormat?.mediaConfig?.image?.required || selectedFormat?.requiresImage) && !question.imageUrl) { setError("Dạng câu hỏi này yêu cầu ảnh. Hãy chọn ảnh từ thư viện môn học trước khi lưu."); return; }
    const hasAudio = Boolean(question.audioUrl || (editor !== "new" && (editor.data.hostStimulus?.audioUrl || editor.data.stimuli?.some((stimulus) => stimulus.audioUrl))));
    if (!configMode && (selectedFormat?.mediaConfig?.audio?.required || selectedFormat?.requiresAudio) && !hasAudio) { setError("This question format requires audio."); return; }
    const requiredStimuli = configMode ? configTypeDefinition?.validation.requiredStimulus ?? [] : selectedQuestionType?.validation?.requiredStimulus ?? [];
    if (requiredStimuli.includes("IMAGE") && !question.imageUrl) { setError("Dạng câu hỏi này yêu cầu ảnh."); return; }
    if (requiredStimuli.includes("AUDIO") && !hasAudio) { setError("Dạng câu hỏi này yêu cầu audio."); return; }
    const existingAnswerKeys = editor === "new" ? [] : editor.data.answerKeys;
    const answerKeys: BankQuestion["data"]["answerKeys"] = isClozeType
      ? (Array.isArray(authoringData.gaps) ? authoringData.gaps as Array<Record<string, unknown>> : []).sort((a, b) => Number(a.gapNo) - Number(b.gapNo)).map((gap) => ({
          fullMarkAnswer: String(gap.correctAnswer).trim(),
          acceptedVariants: String(gap.acceptedVariants ?? "").split("\n").map((item) => item.trim()).filter(Boolean),
          notes: `CLOZE_GAP:${Number(gap.gapNo)}${gap.caseSensitive ? ":CASE_SENSITIVE" : ""}`,
        }))
      : answer
      ? [{ ...(existingAnswerKeys[0] ?? {}), fullMarkAnswer: answer, acceptedVariants: String(form.get("variants") ?? "").split("\n").map((item) => item.trim()).filter(Boolean) }, ...existingAnswerKeys.slice(1)]
      : existingAnswerKeys;
    const oldImageUrl = editor === "new" ? null : editor.data.question.imageUrl ?? null;
    const oldAudioUrl = editor === "new" ? null : editor.data.question.audioUrl ?? null;
    const oldVideoUrl = editor === "new" ? null : editor.data.stimuli?.find((stimulus) => typeof stimulus.videoUrl === "string")?.videoUrl ?? null;
    const originalStimuli = editor === "new" ? [] : editor.data.stimuli ?? [];
    const oldTextAttachment = originalStimuli.find(isTextAttachment);
    const stimuli = originalStimuli.filter((stimulus) =>
      stimulus !== oldTextAttachment &&
      !(oldImageUrl && stimulus.imageUrl === oldImageUrl) &&
      !(oldAudioUrl && stimulus.audioUrl === oldAudioUrl) &&
      !(oldVideoUrl && stimulus.videoUrl === oldVideoUrl) &&
      !(typeof stimulus.title === "string" && stimulus.title.startsWith("dynamic-authoring:"))
    );
    let stimulusOrder = stimuli.reduce((maximum, stimulus) => Math.max(maximum, Number(stimulus.orderNo) || 0), 0) + 1;
    if (attachedText.trim()) {
      const orderNo = Number(oldTextAttachment?.orderNo) || stimulusOrder;
      stimuli.push({
        ...oldTextAttachment,
        orderNo,
        type: "TEXT",
        title: textAttachmentTitle,
        content: attachedText.trim(),
      });
      stimulusOrder = Math.max(stimulusOrder, orderNo + 1);
    }
    for (const stimulus of authoringPromptStimuli(authoringFields, authoringData)) stimuli.push({ orderNo: stimulusOrder++, ...stimulus });
    if (authoringImageUrl) stimuli.push({ orderNo: stimulusOrder++, type: "IMAGE", title: "Picture stimulus", content: null, imageUrl: authoringImageUrl });
    if (authoringAudioUrl) stimuli.push({ orderNo: stimulusOrder++, type: "AUDIO", title: "Audio stimulus", content: null, audioUrl: authoringAudioUrl });
    if (authoringVideoUrl) stimuli.push({ orderNo: stimulusOrder, type: "VIDEO", title: "Video stimulus", content: null, videoUrl: authoringVideoUrl });
    const body = {
      ...(editor === "new" ? { subjectId: current.id } : {}),
      ...(editor === "new" ? { semesterId: Number(selectedSemesterId) } : {}),
      ...(!configMode ? { questionTypeId: Number(selectedQuestionType?.id), questionFormatCode: formatCode } : { questionConfigurationId: selectedConfiguration!.id }), question,
      cloIds: selectedExtraCloIds.map(Number),
      rubricId: allowsRubric && selectedRubricId ? Number(selectedRubricId) : null,
      privateRubric,
      prompts: promptsToSave.map((prompt, index) => ({ orderNo: index + 1, promptText: prompt.promptText, instructions: prompt.instructions ?? null })).filter((prompt) => prompt.promptText.trim()),
      answerKeys: answerKeys.map(({ fullMarkAnswer, acceptedVariants, partialAnswer, partialPoints, notes }) => ({
        fullMarkAnswer,
        ...(acceptedVariants !== undefined ? { acceptedVariants } : {}),
        ...(partialAnswer !== undefined ? { partialAnswer } : {}),
        ...(partialPoints !== undefined ? { partialPoints } : {}),
        ...(notes !== undefined ? { notes } : {}),
      })),
      hostStimulus: editor === "new" ? null : editor.data.hostStimulus ?? null, stimuli,
      scoringRule: editor === "new" ? null : editor.data.scoringRule ?? null,
      status: editor === "new" ? "ACTIVE" : String(form.get("status") ?? editor.status),
    };
    setBusy(true); setError("");
    try {
      if (editor === "new" && examSectionId) await apiFetch(`/api/v1/sections/${examSectionId}/items/from-authoring`, { method: "POST", body: JSON.stringify(body) });
      else if (editor === "new") await apiFetch("/api/v1/question-bank", { method: "POST", body: JSON.stringify(body) });
      else await apiFetch("/api/v1/question-bank/" + editor.id, { method: "PATCH", body: JSON.stringify(body) });
      if (editor === "new" && examSectionId && !createOnly) { onExamQuestionCreated?.(); return; }
      setEditor(null); setNotice(editor === "new" ? "Đã lưu câu hỏi ở trạng thái bản nháp." : editor.workflowStatus === "APPROVED" ? "Đã cập nhật câu hỏi. Câu hỏi chuyển về bản nháp và cần gửi duyệt lại." : "Đã cập nhật câu hỏi.");
      if (createFlow && editor === "new") {
        if (createOnly) { router.push(returnHref); return; }
        setCreateFlow(false);
      }
      await load();
    } catch (cause) { setError(errText(cause)); }
    finally { setBusy(false); }
  }
  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    void save(event);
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
        const pendingDelta = action === "submit" ? (role === "MANAGER" ? 0 : 1) : -1;
        setPendingReviewCount((count) => Math.max(0, count + pendingDelta));
      }
      if (action === "approve" || action === "reject" || (action === "submit" && role === "MANAGER")) setDetail(null);
      setNotice(action === "submit" && role === "MANAGER" ? "Câu hỏi đã được phê duyệt và đưa vào kho." : action === "submit" ? "Đã gửi câu hỏi chờ quản lý duyệt." : action === "approve" ? "Đã phê duyệt câu hỏi." : "Đã từ chối câu hỏi.");
      await load();
      return true;
    } catch (cause) { setError(errText(cause)); return false; }
    finally { setBusy(false); }
  }

  const detailQuestion = detail?.data.question;
  const detailCloIds = detailQuestion ? [...new Set([...(units.find((unit) => unit.id === detailQuestion.unitId)?.cloIds ?? []), ...(detail?.data.cloIds ?? [])])] : [];
  const detailClos = detailCloIds.map((id) => clos.find((clo) => clo.id === id)).filter((clo): clo is Clo => Boolean(clo));
  const detailStimuli = detail?.data.stimuli ?? [];
  const detailTextAttachment = detailStimuli.find(isTextAttachment)?.content;
  const detailAudioUrl = detailQuestion?.audioUrl || detail?.data.hostStimulus?.audioUrl || detailStimuli.find((stimulus) => typeof stimulus.audioUrl === "string")?.audioUrl;
  const detailImageUrl = detailQuestion?.imageUrl || detailStimuli.find((stimulus) => typeof stimulus.imageUrl === "string")?.imageUrl as string | undefined;
  const detailVideoStimulus = detailStimuli.find((stimulus) => typeof stimulus.videoUrl === "string");
  const detailVideoUrl = typeof detailVideoStimulus?.videoUrl === "string" ? detailVideoStimulus.videoUrl : undefined;
  const canEditDetail = Boolean(detail && (role === "ADMIN" || role === "MANAGER" || (role === "LECTURER" && lecturerViewMode === "mine" && detail.createdBy?.id === accountId)));

  const editFormRef = useRef<HTMLFormElement>(null);
  const editorBaselineRef = useRef<string | null>(null);
  const editorSnapshotRef = useRef<() => string>(() => "");
  function editorSnapshot() {
    const form = editFormRef.current;
    const formData = form ? Array.from(new FormData(form).entries()).map(([key, value]) => `${key}=${String(value)}`).join("&") : "";
    return JSON.stringify([formatCode, authorResponseMode, questionConfigurationId, pinnedConfiguration?.id ?? null, authoringData, questionConfiguration, enginePrompts, promptPreview, selectedAudioUrl, selectedImageUrl, selectedVideoUrl, attachedText, selectedUnitId, selectedExtraCloIds, selectedRubricId, privateRubricEnabled, privateRubricName, privateRubricCriteria, formData]);
  }
  useEffect(() => { editorSnapshotRef.current = editorSnapshot; });
  useEffect(() => { editorBaselineRef.current = editor ? editorSnapshotRef.current() : null; }, [editor]);
  function requestCloseEditor() {
    if (busy) return;
    if (editorBaselineRef.current !== null && editorBaselineRef.current !== editorSnapshotRef.current() && !window.confirm("Câu hỏi có thay đổi chưa lưu. Đóng và bỏ các thay đổi này?")) return;
    if (createFlow) closeCreateFlow(); else setEditor(null);
  }

  const editFooter = (
    <footer className={`${styles.editorFooter} ${styles.editDrawerFooter}`}><span className={styles.footerMeta}><code>{(questionTypeCode ?? formatCode) || "—"}</code><span>{configMode ? selectedConfiguration?.version?.definition.response.mode : selectedQuestionType?.response?.modes.some((mode) => audioResponseModes.has(mode)) ? "Trả lời bằng lời nói" : "Trả lời bằng văn bản"}</span></span><button type="button" className={`secondary-button ${styles.footerCancel}`} onClick={requestCloseEditor} disabled={busy}>Hủy</button>{editTab !== "content" && <button type="button" className="secondary-button" onClick={() => setEditTab(editTab === "setup" ? "content" : editTab === "media" ? "setup" : "media")} disabled={busy}>Quay lại</button>}{editTab !== "grading" ? <button type="button" className="primary-button" onClick={() => setEditTab(editTab === "content" ? "setup" : editTab === "setup" ? "media" : "grading")} disabled={busy}>Tiếp theo</button> : <button type="submit" form="question-edit-form" className="primary-button" disabled={busy || (configMode ? !selectedConfiguration : !formatCode || !selectedQuestionType)}>{busy ? <><LoaderCircle size={14} />Đang lưu</> : <><Plus size={14} />Lưu câu hỏi</>}</button>}</footer>
  );
  const standaloneCreatePage = createOnly && createFlow;
  const createDialog = createFlow && !createOnly;
  const embeddedExam = Boolean(examSectionId) && !createOnly;
  const hideBankChrome = createOnly || embeddedExam;

  const pageContent = <div className={`content-wrap ${styles.page}`}>
      {!hideBankChrome && <section className={`builder-heading ${styles.heading}`}><div><div className="eyebrow"><span className="eyebrow-dot" />NGÂN HÀNG CÂU HỎI <span className={styles.headingSubject}>{current?.code ?? ""}</span></div><h1>Kho câu hỏi</h1><p>Quản lý câu hỏi dùng chung trong môn học, độc lập với Template và bộ đề.</p>{current && !loading && !activeTypes.length && <p>Môn học chưa có Question Type đang hoạt động.</p>}</div><button className={`primary-button ${styles.createButton}`} onClick={() => setCreateFlow(true)} disabled={!current || !activeTypes.length}><Plus size={16} />Tạo câu hỏi</button></section>}
    {notice && <div className="management-notice"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng"><X size={14} /></button></div>}
    {examTarget && !editor && !error && <div className="builder-loading">
      {configSubjectId === current?.id && !hasAuthoringOptions ? "Phần này chưa có dạng câu hỏi phù hợp đang hoạt động." : "Đang tải trình soạn câu hỏi…"}
      <button type="button" className="secondary-button" onClick={() => router.push(returnHref)}>Về cấu hình đề</button>
    </div>}
    {error && !editor && <div className="api-error" role="alert">{error}</div>}
    {!hideBankChrome && <section className={`panel question-bank-panel ${styles.panel}`}><header className={`panel-heading ${styles.panelHeading}`}><div><div className={styles.panelTitleRow}><h2 className={styles.panelTitle}>Danh sách câu hỏi <span className="count-pill">{total}</span></h2>{(role === "ADMIN" || role === "MANAGER") && <button type="button" className={`${styles.reviewQueueButton}${workflowStatus === "SUBMITTED" ? ` ${styles.reviewQueueActive}` : ""}`} aria-pressed={workflowStatus === "SUBMITTED"} onClick={() => { setWorkflowStatus(workflowStatus === "SUBMITTED" ? "" : "SUBMITTED"); setPage(1); }}><ClipboardCheck size={14} /><span>{workflowStatus === "SUBMITTED" ? "Đang xem chờ duyệt" : "Chờ duyệt"}</span><b>{pendingReviewCount}</b></button>}</div><p className={styles.subjectName}>{current?.name ?? "Đang tải môn học"}</p></div><div className={`management-toolbar ${styles.filters}${role === "ADMIN" || role === "MANAGER" ? ` ${styles.filtersWithArchive}` : ""}${role === "LECTURER" && lecturerViewMode === "shared" ? ` ${styles.filtersSingleSearch}` : ""}`}>
      {!(role === "LECTURER" && lecturerViewMode === "shared") && <DropdownSelect ariaLabel="Lọc theo duyệt câu hỏi" value={workflowStatus} onChange={(value) => { setWorkflowStatus(value); setPage(1); }} options={[{ value: "", label: "Mọi trạng thái duyệt" }, { value: "DRAFT", label: "Bản nháp" }, { value: "SUBMITTED", label: "Chờ duyệt" }, { value: "APPROVED", label: "Đã phê duyệt" }, { value: "REJECTED", label: "Bị từ chối" }]} />}
       {(role === "ADMIN" || role === "MANAGER") && <DropdownSelect ariaLabel="Lọc câu hỏi đã archive" value={archiveStatus} onChange={(value) => { setArchiveStatus(value as "CURRENT" | "ARCHIVED" | "ALL"); setPage(1); }} options={[{ value: "CURRENT", label: "Đang trong kho" }, { value: "ARCHIVED", label: "Đã archive" }, { value: "ALL", label: "Tất cả câu hỏi" }]} />}
        <label className={`table-search ${styles.search}`}><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm nội dung hoặc mã Q_123..." aria-label="Tìm câu hỏi hoặc mã Q_number" /></label>
     </div></header>
    {role === "LECTURER" && <div className={styles.lecturerViewModes} role="group" aria-label="Chế độ xem kho câu hỏi"><span className={styles.lecturerViewLabel}>Phạm vi xem</span><div className={styles.lecturerViewSwitch}><button type="button" aria-pressed={lecturerViewMode === "mine"} className={lecturerViewMode === "mine" ? styles.lecturerViewActive : ""} onClick={() => { setLecturerViewMode("mine"); setWorkflowStatus(""); setPage(1); }}>Câu hỏi của tôi</button><button type="button" aria-pressed={lecturerViewMode === "shared"} className={lecturerViewMode === "shared" ? styles.lecturerViewActive : ""} onClick={() => { setLecturerViewMode("shared"); setWorkflowStatus(""); setPage(1); }}>Kho chung <small>Đã duyệt</small></button></div></div>}
    <div className={styles.questionTypeTabs} role="group" aria-label="Question Type">
      <button type="button" aria-pressed={!format} className={`${styles.questionTypeTab}${!format ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setFormat(""); setPage(1); }}>Tất cả loại câu hỏi</button>
      {activeTypes.map((type) => <button key={type.code} type="button" aria-pressed={format === type.code} className={`${styles.questionTypeTab}${format === type.code ? ` ${styles.questionTypeTabActive}` : ""}`} onClick={() => { setFormat(type.code); setPage(1); }}>{type.name}</button>)}
    </div>
    {loading ? <div className="builder-loading"><LoaderCircle size={19} />Đang tải kho câu hỏi…</div> : rows.length === 0 ? <div className="builder-empty"><FileQuestion size={23} /><b>{error ? "Không tải được dữ liệu" : role === "LECTURER" && lecturerViewMode === "shared" ? "Không tìm thấy câu hỏi phù hợp trong kho chung" : workflowStatus === "SUBMITTED" ? "Chưa có câu hỏi chờ duyệt" : "Kho môn học chưa có câu hỏi"}</b><span>{error || (role === "LECTURER" && lecturerViewMode === "shared" ? "Kho chung chỉ hiển thị câu hỏi đã được phê duyệt." : workflowStatus === "SUBMITTED" ? "Câu hỏi Giảng viên gửi duyệt sẽ xuất hiện tại đây." : "Tạo câu hỏi đầu tiên cho môn học này.")}</span></div> : <div className={styles.tableScroll}><table className={styles.questionTable}>
      <thead><tr><th>Mã</th><th>Câu hỏi</th><th>Dạng câu hỏi</th><th>Độ khó</th><th>Mức độ tư duy</th><th>Unit</th><th>CLO</th><th>Người tạo</th><th>Trạng thái</th></tr></thead>
      <tbody>{rows.map((row) => {
        const formatLabel = questionTypes.find((type) => type.code === row.questionTypeCode)?.name ?? row.questionFormatSnapshot?.name ?? options.find((item) => item.value === row.questionFormatCode)?.label ?? row.questionFormatSnapshot?.label ?? row.questionFormatCode;
        const q = row.data.question;
        const unit = units.find((item) => item.id === q.unitId);
        const questionClos = [...new Set([...(unit?.cloIds ?? []), ...(row.data.cloIds ?? [])])].map((id) => clos.find((clo) => clo.id === id)).filter((clo): clo is Clo => Boolean(clo));
        const hasAudio = Boolean(q.audioUrl || row.data.hostStimulus?.audioUrl || row.data.stimuli?.some((stimulus) => stimulus.audioUrl));
        const typeLabel = types.find((item) => item.value === q.type)?.label ?? q.type;
        return <tr key={row.id}>
          <td className={styles.idCell}><code>Q_{row.id}</code></td>
          <td className={styles.promptCell}><button type="button" className={styles.promptOpenButton} onClick={() => setDetail(row)} aria-label={`Xem chi tiết câu hỏi #${row.id}`} title="Xem chi tiết câu hỏi"><span className={styles.prompt}>{row.promptText || "Câu hỏi chưa có nội dung."}</span></button><small>{typeLabel}{row.sourceExamFormNo ? ` · Từ Form ${row.sourceExamFormNo}${row.sourceExamFormTitle ? ` — ${row.sourceExamFormTitle}` : ""}` : ""}{q.imageUrl ? " · Có ảnh" : ""}{hasAudio ? " · Có audio" : ""}{row.data.answerKeys[0]?.fullMarkAnswer ? " · Đáp án: " + row.data.answerKeys[0].fullMarkAnswer : ""}</small><div className={styles.questionTimestamps}><span><Clock3 size={11} /><b>Tạo</b><time dateTime={row.createdAt}>{formatQuestionTimestamp(row.createdAt)}</time></span><span><Clock3 size={11} /><b>Sửa</b><time dateTime={row.updatedAt}>{formatQuestionTimestamp(row.updatedAt)}</time></span></div></td>
          <td><span className={styles.formatBadge}>{formatLabel}</span></td>
          <td><span className={`${styles.levelBadge} ${difficultyTone(q.difficulty)}`}>{difficultyLabel(q.difficulty)}</span></td>
          <td><span className={`${styles.levelBadge} ${cognitiveTone(q.cognitiveLevel)}`}>{cognitiveLevelLabel(q.cognitiveLevel)}</span></td>
          <td className={styles.unitCell}>{unit ? "U" + unit.unitNo + " · " + unit.unitName : "—"}</td>
          <td><div className={styles.cloCell} title={questionClos.map((clo) => `${clo.code} · ${clo.name}`).join("\n")}>{questionClos.length ? <><span>{questionClos[0].code}</span>{questionClos.length > 1 && <span className={styles.cloMore}>+{questionClos.length - 1}</span>}</> : "—"}</div></td>
          <td className={styles.creatorCell}><span title={row.createdBy?.fullName ?? undefined}>{row.createdBy?.fullName ?? "Không rõ"}</span>{row.createdBy?.email && <small title={row.createdBy.email}>{row.createdBy.email}</small>}</td>
          <td><span className={`${styles.statusBadge} ${styles["workflow" + (row.workflowStatus ?? "APPROVED")]}`} title={row.rejectionReason ?? undefined}><i />{workflowStatusLabels[row.workflowStatus ?? "APPROVED"]}{row.rejectionReason ? " · Lý do" : ""}</span></td>
        </tr>;
      })}</tbody>
    </table></div>}
    <footer className={styles.footer}><span>Trang {page} · {rows.length} / {total} câu</span><div className={styles.pagination}><button type="button" className={styles.pageButton} disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} aria-label="Trang trước"><ChevronLeft size={15} /></button><b aria-current="page">{page}</b><button type="button" className={styles.pageButton} disabled={page * limit >= total || loading} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></footer>
    </section>}
    {detail && detailQuestion && <Portal><div className={`modal-backdrop ${styles.questionDetailBackdrop}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDetail(null); }}><section className={styles.questionDetailDrawer} role="dialog" aria-modal="true" aria-labelledby="question-detail-title"><header className={styles.questionDetailHeader}><div><span className="modal-kicker">{current?.code ?? "KHO CÂU HỎI"} · CÂU HỎI #{detail.id}</span><h2 id="question-detail-title">Chi tiết câu hỏi</h2><span className={`${styles.statusBadge} ${styles["workflow" + detail.workflowStatus]}`}><i />{workflowStatusLabels[detail.workflowStatus]}</span></div><button type="button" className="icon-button" onClick={() => setDetail(null)} aria-label="Đóng chi tiết"><X size={18} /></button></header><div className={styles.questionDetailTimes}><span><Clock3 size={12} /><b>Được tạo</b><time dateTime={detail.createdAt}>{formatQuestionTimestamp(detail.createdAt)}</time></span><span><Clock3 size={12} /><b>Chỉnh sửa gần nhất</b><time dateTime={detail.updatedAt}>{formatQuestionTimestamp(detail.updatedAt)}</time></span></div><div className={styles.questionDetailContent}><section><h3>Nội dung câu hỏi</h3><QuestionCandidatePreview questionTypeLabel={detail.questionFormatSnapshot?.name ?? detail.questionFormatSnapshot?.label ?? detail.questionFormatCode} prompt={detail.promptText ?? detailQuestion.promptText ?? ""} responseMode={audioResponseModes.has(detailQuestion.responseMode) ? "AUDIO" : "TEXT"} attachedText={typeof detailTextAttachment === "string" ? detailTextAttachment : undefined} imageUrl={detailImageUrl || undefined} audioUrl={detailAudioUrl || undefined} videoUrl={detailVideoUrl} /></section><section><h3>Thông tin</h3><dl className={styles.questionDetailMeta}><div><dt>Dạng câu hỏi</dt><dd>{detail.questionFormatSnapshot?.name ?? detail.questionFormatSnapshot?.label ?? detail.questionFormatCode}</dd></div><div><dt>Loại</dt><dd>{types.find((item) => item.value === detailQuestion.type)?.label ?? detailQuestion.type}</dd></div><div><dt>Độ khó</dt><dd>{difficultyLabel(detailQuestion.difficulty)}</dd></div><div><dt>Mức độ tư duy</dt><dd>{cognitiveLevelLabel(detailQuestion.cognitiveLevel)}</dd></div><div><dt>Kỹ năng</dt><dd>{detailQuestion.skillTag ?? detail.skillTag ?? "—"}</dd></div><div><dt>Học kỳ</dt><dd>{detail.semester ? `${detail.semester.name} (${detail.semester.code})` : "Chưa gắn kỳ"}</dd></div><div><dt>Unit</dt><dd>{units.find((item) => item.id === detailQuestion.unitId)?.unitName ?? "—"}</dd></div><div><dt>CLO</dt><dd>{detailClos.map((clo) => clo.code).join(", ") || "—"}</dd></div><div><dt>Điểm tối đa</dt><dd>{detailQuestion.maxPoints}</dd></div></dl></section>{detail.data.answerKeys.length > 0 && <section><h3>Đáp án và hướng dẫn chấm</h3><div className={styles.questionDetailAnswers}>{detail.data.answerKeys.map((answer, index) => <article key={index}><b>Đáp án {index + 1}</b><p>{answer.fullMarkAnswer || "Chưa có đáp án mẫu."}</p>{answer.acceptedVariants?.length ? <small>Đáp án tương đương: {answer.acceptedVariants.join(" · ")}</small> : null}{answer.notes && <small>{answer.notes}</small>}</article>)}</div></section>}</div>{(role === "ADMIN" || role === "MANAGER") && <section className={styles.questionArchivePanel}><div><b>{detail.archivedAt ? "Câu hỏi đang được archive" : "Trạng thái lưu trữ"}</b><small>{detail.archivedAt ? "Câu hỏi đã ẩn khỏi Giảng viên và không thể thêm vào đề mới." : "Archive sẽ ẩn câu hỏi khỏi Giảng viên và danh sách chọn vào đề mới."}</small></div><button type="button" className="secondary-button" onClick={() => void archiveAction(detail)} disabled={busy}>{detail.archivedAt ? "Khôi phục câu hỏi" : "Archive câu hỏi"}</button></section>}<footer className={styles.questionDetailFooter}><button type="button" className="secondary-button" onClick={() => setDetail(null)} disabled={busy}>Đóng</button>{(role === "ADMIN" || role === "MANAGER") && detail.workflowStatus === "SUBMITTED" ? <><button type="button" className="secondary-button" onClick={() => { setRejecting(detail); setRejectionReason(""); setError(""); }} disabled={busy}>Từ chối</button><button type="button" className="primary-button" onClick={() => void reviewAction(detail, "approve")} disabled={busy}>{busy ? <><LoaderCircle size={14} /> Đang xử lý</> : <><Check size={14} /> Phê duyệt</>}</button></> : <>{detail.workflowStatus !== "SUBMITTED" && canEditDetail && <button type="button" className="secondary-button" onClick={() => { setDetail(null); startEdit(detail); }} disabled={busy}><Pencil size={14} /> Chỉnh sửa</button>}{canEditDetail && detail.workflowStatus === "DRAFT" && <button type="button" className="secondary-button" onClick={() => void reviewAction(detail, "submit")} disabled={busy}>{role === "MANAGER" ? <><Check size={14} /> Phê duyệt ngay</> : <><ClipboardCheck size={14} /> Gửi duyệt</>}</button>}{canEditDetail && (detail.workflowStatus === "DRAFT" || detail.workflowStatus === "REJECTED") && <button type="button" className={`secondary-button ${styles.questionDetailDelete}`} onClick={() => void remove(detail)} disabled={busy}><Trash2 size={14} /> Xóa</button>}</>}</footer></section></div></Portal>}
    {rejecting && <Portal><div className={`modal-backdrop ${styles.rejectDialogBackdrop}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setRejecting(null); }}><section className={styles.rejectDialog} role="alertdialog" aria-modal="true" aria-labelledby="reject-question-title" aria-describedby="reject-question-description"><header><div><span className="modal-kicker">XÁC NHẬN TỪ CHỐI</span><h2 id="reject-question-title">Từ chối câu hỏi #{rejecting.id}?</h2></div><button type="button" className="icon-button" aria-label="Đóng" onClick={() => setRejecting(null)} disabled={busy}><X size={17} /></button></header><p id="reject-question-description">Câu hỏi sẽ được chuyển về trạng thái bị từ chối. Bạn có thể ghi lý do để người tạo biết cần chỉnh sửa nội dung nào.</p><label>Lý do từ chối <span>(không bắt buộc)</span><textarea rows={4} maxLength={1000} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Nhập lý do từ chối..." autoFocus /></label>{error && <div className="api-error" role="alert">{error}</div>}<footer><button type="button" className="secondary-button" onClick={() => setRejecting(null)} disabled={busy}>Hủy</button><button type="button" className={`secondary-button ${styles.rejectConfirmButton}`} disabled={busy} onClick={async () => { if (await reviewAction(rejecting, "reject", rejectionReason)) { setRejecting(null); setRejectionReason(""); } }}>{busy ? <><LoaderCircle size={14} /> Đang xử lý</> : "Xác nhận từ chối"}</button></footer></section></div></Portal>}
    {editor && <Portal inline={standaloneCreatePage}><div className={`${standaloneCreatePage ? "" : "modal-backdrop"} ${styles.editDrawerBackdrop} ${standaloneCreatePage ? styles.createPageBackdrop : ""} ${!standaloneCreatePage ? styles.createDialogBackdrop : ""}`} onMouseDown={(event) => { if (event.target === event.currentTarget) requestCloseEditor(); }}><section className={`question-modal ${styles.editDrawer} ${createFlow ? styles.createPageDialog : ""} ${createDialog ? styles.createQuestionDialog : ""} ${!createFlow && !standaloneCreatePage ? styles.editQuestionDialog : ""}`} role="dialog" aria-modal="true" aria-labelledby="bank-editor-title"><header className={`modal-header ${styles.editDrawerHeader}`}><div><h2 id="bank-editor-title">{editor === "new" ? "Tạo câu hỏi" : "Cập nhật câu hỏi"}</h2>{editor === "new" ? <p>{current?.code ? `${current.code} · ` : ""}Tạo nội dung, phân loại và thiết lập chấm điểm cho câu hỏi.</p> : <p>Câu hỏi #{editor.id}</p>}</div><button className="icon-button" onClick={requestCloseEditor} disabled={busy} aria-label="Đóng"><X size={17} /></button></header>
      {error && <div className={`api-error ${editor !== "new" ? styles.editDrawerError : ""}`} role="alert">{error}</div>}
      {!createFlow && <nav className={styles.editTabs} role="tablist" aria-label="Nhóm thông tin câu hỏi">
        {wizardSteps.map((step, index) => { const active = editTab === step.key; const completed = index < wizardSteps.findIndex((item) => item.key === editTab); return <button key={step.key} type="button" role="tab" aria-selected={active} className={active ? styles.editTabActive : completed ? styles.editTabDone : ""} onClick={() => setEditTab(step.key)}><span className={styles.stepIndex} aria-hidden="true">{completed ? <Check size={11} /> : index + 1}</span><span>{step.label}</span></button>; })}
      </nav>}
    <form id={createFlow ? "question-create-form" : "question-edit-form"} ref={editFormRef} className={`form-grid ${styles.editDrawerForm}`} onSubmit={handleFormSubmit}>
        <div className={`form-full ${styles.editTabPanel} ${styles.editContentPanel}`} role={createFlow ? undefined : "tabpanel"} hidden={!createFlow && editTab !== "content"}>
        {createFlow && <div className={`form-full ${styles.formSectionHeading}`}><h3>Nội dung câu hỏi</h3><p>Chọn dạng câu hỏi rồi nhập nội dung hiển thị cho thí sinh.</p></div>}
        <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Thông tin câu hỏi</h3><p>Nội dung hiển thị cho thí sinh và thông tin gắn kèm.</p></header>
          <div className={styles.editorSectionBody}>
        {editor !== "new" && <div className={`form-full ${styles.semesterMeta}`}><span>Học kỳ</span><strong>{editor.semester ? `${editor.semester.name} (${editor.semester.code})` : "Chưa gắn kỳ (dữ liệu cũ)"}</strong></div>}
        {editor === "new" ? <label className={!configMode && responseModeChoices.length > 1 ? undefined : "form-full"}>Dạng câu hỏi<DropdownSelect ariaLabel="Dạng câu hỏi" value={configMode ? `config:${questionConfigurationId}` : formatCode} onChange={(value) => value.startsWith("config:") ? changeConfiguration(value.slice("config:".length)) : changeFormat(value)} options={[
          ...authorableTypes.map((type) => ({ value: type.code, label: `${type.name} · ${type.code}` })),
          ...visibleConfigurations.map((configuration) => ({ value: `config:${configuration.id}`, label: `${configuration.name} · ${configuration.code}` })),
        ]} placeholder="Chọn dạng câu hỏi" /></label> : !configMode && <label>Dạng câu hỏi<DropdownSelect ariaLabel="Dạng câu hỏi" value={formatCode} onChange={changeFormat} options={questionTypes.map((type) => ({ value: type.code, label: `${type.name} · ${type.code}` }))} placeholder="Chọn dạng câu hỏi" /></label>}
        {!configMode && responseModeChoices.length > 1 && <div className={styles.responseModeField}>
          <label htmlFor="question-response-mode">Cách trả lời</label>
          <Select items={responseModeChoices} value={authorResponseMode} onValueChange={(mode) => { if (mode) setAuthorResponseMode(mode); }} modal={false}>
            <SelectTrigger id="question-response-mode" className="w-full data-[size=default]:h-[37px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} positionerClassName="z-[1200]">
              {responseModeChoices.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>}
        {editor !== "new" || hasSelectedFormat ? isClozeType ? <section className={`form-full ${styles.dynamicDefinitionFields}`}><ClozeAuthoringEditor value={authoringData} onChange={(value) => { setAuthoringData(value); setPromptPreview(String(value.prompt ?? "")); }} /></section> : contentAuthoringFields.length ? <section className={`form-full ${styles.dynamicDefinitionFields}`}><DynamicAuthoringFields fields={contentAuthoringFields} value={authoringData} onChange={(value) => { setAuthoringData(value); setPromptPreview(firstAuthoringText(contentAuthoringFields,value)); setSelectedImageUrl(firstTypedValue(contentAuthoringFields,value,"IMAGE")); setSelectedAudioUrl(firstTypedValue(contentAuthoringFields,value,"AUDIO")); setSelectedVideoUrl(firstTypedValue(contentAuthoringFields,value,"VIDEO")); }} /></section> : <label className="form-full">Nội dung câu hỏi <span className={styles.requiredMark} aria-hidden="true">*</span><textarea name="promptText" rows={3} required value={promptPreview} onChange={(event) => setPromptPreview(event.target.value)} /></label> : null}
          </div>
        </section>
        {hasSelectedFormat && <details className={`form-full ${styles.candidatePreview}`}><summary><span>Xem trước phía thí sinh</span><ChevronDown size={14} className={styles.previewChevron} aria-hidden="true" /></summary><QuestionCandidatePreview questionTypeLabel={selectedConfiguration?.questionType.name ?? selectedQuestionType?.name ?? selectedFormat?.label ?? "Loại câu hỏi"} prompt={promptPreview} responseMode={isAudioResponse ? "AUDIO" : "TEXT"} attachedText={attachedText} imageUrl={selectedImageUrl || undefined} audioUrl={selectedAudioUrl || undefined} videoUrl={selectedVideoUrl || undefined} /></details>}
        </div>
        <div className={`form-full ${styles.editTabPanel}`} role={createFlow ? undefined : "tabpanel"} hidden={createFlow ? !hasSelectedFormat : editTab !== "setup"}>
        {createFlow && <div className={`form-full ${styles.formSectionHeading}`}><h3>Phân loại</h3></div>}
        <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Phân loại học thuật</h3><p>Gắn Unit, kỹ năng và CLO; thiết lập độ khó, mức độ tư duy.</p></header>
          <div className={styles.editorSectionBody}>
        {(!configMode || isEssayType) && <label>Kỹ năng<DropdownSelect key={isEssayType ? `ESSAY-${responseModeForFields}` : formatCode} ariaLabel="Kỹ năng" name="skillTag" defaultValue={selectedSkill} options={skillOptions} /></label>}
        <label className={!configMode || isEssayType ? undefined : "form-full"}>Unit<DropdownSelect searchable ariaLabel="Unit" name="unitId" value={selectedUnitId} onChange={(value) => { setSelectedUnitId(value); const inherited = units.find((unit) => String(unit.id) === value)?.cloIds ?? []; setSelectedExtraCloIds((ids) => ids.filter((id) => !inherited.includes(Number(id)))); }} options={[{ value: "", label: "Không gắn Unit" }, ...units.map((unit) => ({ value: String(unit.id), label: "U" + unit.unitNo + " · " + unit.unitName }))]} /></label>
        <fieldset className={`form-full ${styles.cloPicker}`}><legend>CLO <span>{selectedExtraCloIds.length + inheritedCloIds.length} đã chọn</span></legend>{clos.length ? <div className={styles.cloPickerOptions}>{clos.map((clo) => { const inherited = inheritedCloIds.includes(clo.id); const checked = inherited || selectedExtraCloIds.includes(String(clo.id)); return <label key={clo.id} className={inherited ? styles.cloInherited : ""}><input type="checkbox" checked={checked} disabled={inherited} onChange={(event) => setSelectedExtraCloIds((ids) => event.target.checked ? [...ids, String(clo.id)] : ids.filter((id) => id !== String(clo.id)))} /><span><b>{clo.code}</b> · {clo.name}{inherited ? " · Từ Unit" : ""}</span></label>; })}</div> : <small>Môn học chưa có CLO.</small>}</fieldset>
          </div>
        </section>
        <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Mức độ đánh giá</h3></header>
          <div className={styles.editorSectionBody}>
        <label>Độ khó<DropdownSelect ariaLabel="Độ khó" name="difficulty" defaultValue={editor === "new" ? "EASY" : editor.data.question.difficulty ?? "EASY"} options={difficulty} /></label>
        <label>Mức độ tư duy<DropdownSelect ariaLabel="Mức độ tư duy" name="cognitiveLevel" defaultValue={editor === "new" ? "RECOGNIZE" : editor.data.question.cognitiveLevel ?? "RECOGNIZE"} options={cognitiveLevels} /></label>
          </div>
        </section>
        {!isEssayType && selectedQuestionType && questionConfiguration && authorResponseMode === "SPEAK_ALOUD" && <section className={`form-full ${styles.editorSection} ${styles.engineAuthoring}`} aria-labelledby="qengine-settings-title">
          <h3 id="qengine-settings-title">Thiết lập câu trả lời</h3>
          <div className="form-grid">
            <label>Thời gian chuẩn bị (giây)<input name="enginePreparationTimeSec" type="number" min="0" max="3600" value={questionConfiguration.preparationTimeSec} onChange={(event) => setQuestionConfiguration((current) => current ? { ...current, preparationTimeSec: Number(event.target.value) } : current)} /></label>
            <label>Thời gian trả lời (giây)<input name="engineResponseTimeSec" type="number" min="1" max="3600" value={questionConfiguration.responseTimeSec} onChange={(event) => setQuestionConfiguration((current) => current ? { ...current, responseTimeSec: Number(event.target.value) } : current)} /></label>
            <label>Cấu trúc task<DropdownSelect ariaLabel="Cấu trúc task" value={questionConfiguration.structure} onChange={(value) => setQuestionConfiguration((current) => current ? { ...current, structure: value as SpeakingQuestionConfiguration["structure"] } : current)} options={selectedQuestionType.structures.map((value) => ({ value, label: value.replaceAll("_", " ") }))} /></label>
            <label>Tương tác<DropdownSelect ariaLabel="Tương tác" value={questionConfiguration.interaction} onChange={(value) => setQuestionConfiguration((current) => current ? { ...current, interaction: value as SpeakingQuestionConfiguration["interaction"] } : current)} options={selectedQuestionType.interactions.map((value) => ({ value, label: value.replaceAll("_", " ") }))} /></label>
            {["MULTIPLE_PROMPTS", "COMPOSITE", "SEQUENTIAL"].includes(questionConfiguration.structure) && <div className={`form-full ${styles.enginePromptList}`}>
              <div className={styles.enginePromptHeading}><strong>Prompts theo thứ tự</strong><button type="button" className="secondary-button" onClick={() => setEnginePrompts((current) => [...current, { orderNo: current.length + 1, promptText: "" }])}><Plus size={14} />Thêm prompt</button></div>
              {enginePrompts.map((prompt, index) => <div className={styles.enginePromptRow} key={index}><label>Prompt {index + 1}<textarea rows={2} value={prompt.promptText} onChange={(event) => setEnginePrompts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, promptText: event.target.value } : item))} /></label><label>Hướng dẫn (tùy chọn)<input value={prompt.instructions ?? ""} onChange={(event) => setEnginePrompts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, instructions: event.target.value } : item))} /></label><button type="button" className="icon-button" aria-label={`Xóa prompt ${index + 1}`} onClick={() => setEnginePrompts((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /></button></div>)}
            </div>}
          </div>
        </section>}
        {(selectedFormat?.componentSchema ?? []).length > 0 && <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Trường bổ sung</h3></header>
          <div className={styles.editorSectionBody}>
        {(selectedFormat?.componentSchema ?? []).map((component) => <label className="form-full" key={component.id}>{component.label}{component.required ? " *" : ""}{(["RADIO_GROUP", "CHECKBOX_GROUP", "DROPDOWN", "DRAG_DROP", "SORTABLE_LIST", "RICH_TEXT", "ESSAY_EDITOR"].includes(component.type)) ? <textarea name={`componentData_${component.id}`} rows={3} required={component.required} defaultValue={editor === "new" || editor.questionFormatCode !== formatCode ? "" : editor.data.question.componentData?.[component.id] ?? ""} placeholder={component.instructions || component.label} /> : <input name={`componentData_${component.id}`} required={component.required} defaultValue={editor === "new" || editor.questionFormatCode !== formatCode ? "" : editor.data.question.componentData?.[component.id] ?? ""} placeholder={component.instructions || component.label} />}</label>)}
          </div>
        </section>}
        </div>
        <div className={`form-full ${styles.editTabPanel}`} role={createFlow ? undefined : "tabpanel"} hidden={createFlow ? !hasSelectedFormat : editTab !== "media"}>
        {createFlow && <div className={`form-full ${styles.formSectionHeading}`}><h3>Tư liệu đính kèm</h3></div>}
        <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Tư liệu câu hỏi</h3><p>Đoạn văn hoặc tư liệu nghe / nhìn đính kèm để thí sinh đọc trước khi trả lời.</p></header>
          <div className={styles.editorSectionBody}>
        <label className="form-full">Văn bản
          <Textarea name="attachedText" value={attachedText} onChange={(event) => setAttachedText(event.target.value)} rows={6} placeholder="Nhập hoặc dán đoạn văn" />
        </label>
        {createFlow && hasImageResource && <div className={`form-full ${styles.resourceCenterActions}`}><a className="secondary-button" href="/image-library"><FileImage size={14} />Thư viện ảnh</a></div>}
        {hasImageResource && <label className="form-full">Hình ảnh<DropdownSelect matchTriggerWidth ariaLabel="Chọn ảnh từ thư viện môn học" value={selectedImageUrl} onChange={(url) => { setSelectedImageUrl(url); setAuthoringData((value) => ({ ...value, image: url })); }} options={[{ value: "", label: "Không gắn ảnh" }, ...imageAssets.filter((asset) => !asset.archivedAt || asset.url === selectedImageUrl).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedImageUrl && !imageAssets.some((asset) => asset.url === selectedImageUrl) ? [{ value: selectedImageUrl, label: "Ảnh hiện đang gắn (URL cũ)" }] : [])]} />{selectedImageUrl && <img src={selectedImageUrl} alt="Xem trước ảnh câu hỏi" style={{ display: "block", maxWidth: "100%", maxHeight: 180, objectFit: "contain", objectPosition: "left center", marginTop: 10, border: "1px solid #e2e8f0", borderRadius: 8, background: "#f8fafc" }} />}</label>}
        {hasAudioResource && <label className="form-full">Audio<DropdownSelect matchTriggerWidth ariaLabel="Chọn audio từ thư viện môn học" value={selectedAudioUrl} onChange={(url) => { setSelectedAudioUrl(url); setAuthoringData((value) => ({ ...value, audio: url })); }} options={[{ value: "", label: "Không gắn audio" }, ...audioAssets.filter((asset) => !asset.archivedAt).map((asset) => ({ value: asset.url, label: asset.fileName })), ...(selectedAudioUrl && !audioAssets.some((asset) => asset.url === selectedAudioUrl) ? [{ value: selectedAudioUrl, label: "Audio hiện đang gắn" }] : [])]} /></label>}
        {hasAudioResource && <div className={`form-full ${styles.resourceCenterActions}`}><a className="secondary-button" href="/audio-library"><FileMusic size={14} />Thư viện audio</a></div>}
        {hasAudioResource && selectedAudioUrl && <audio className="form-full w-full" controls preload="metadata" src={selectedAudioUrl} aria-label="Nghe thử audio đã chọn" />}
        {hasVideoResource && <label className="form-full">Video<input type="url" value={selectedVideoUrl} onChange={(event) => setSelectedVideoUrl(event.target.value)} placeholder="https://.../stimulus.mp4" /></label>}
          </div>
        </section>
        </div>
        {createFlow && selectedVideoUrl && <video className="form-full max-h-48 w-full" controls preload="metadata" src={selectedVideoUrl} aria-label="Xem thử video đã chọn" />}
        <div className={`form-full ${styles.editTabPanel}`} role={createFlow ? undefined : "tabpanel"} hidden={createFlow ? !hasSelectedFormat : editTab !== "grading"}>
        {createFlow && <div className={`form-full ${styles.formSectionHeading}`}><h3>Đáp án và chấm điểm</h3></div>}
        <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Đáp án chuẩn</h3><p>Đáp án đúng và sai số chấp nhận được khi chấm tự động.</p></header>
          <div className={styles.editorSectionBody}>
        {gradingAuthoringFields.length > 0 && <div className={`form-full ${styles.gradingFields}`}><DynamicAuthoringFields fields={gradingAuthoringFields} value={authoringData} onChange={setAuthoringData} /></div>}
        {!hasConfiguredAcceptedAnswers && !hasStructuredAnswer && <label>Đáp án mẫu / hướng dẫn chấm<textarea name="answer" rows={3} defaultValue={editor === "new" ? "" : editor.data.answerKeys[0]?.fullMarkAnswer ?? ""} /></label>}
        {!hasConfiguredAcceptedAnswers && !hasStructuredAnswer && <label>Đáp án tương đương<textarea name="variants" rows={3} defaultValue={editor === "new" ? "" : (editor.data.answerKeys[0]?.acceptedVariants ?? []).join("\n")} placeholder="Mỗi đáp án một dòng" /></label>}
          </div>
        </section>
        {allowsRubric && <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Cấu hình chấm điểm</h3></header>
          <div className={styles.editorSectionBody}>
          <label className="form-full">Rubric dùng chung<DropdownSelect searchable matchTriggerWidth ariaLabel="Rubric dùng chung" value={privateRubricEnabled ? "" : selectedRubricId} onChange={(value) => { setSelectedRubricId(value); if (value) setPrivateRubricEnabled(false); }} options={[{ value: "", label: rubricsLoading ? "Đang tải rubric…" : "Chọn rubric dùng chung" }, ...rubrics.map((rubric) => ({ value: String(rubric.id), label: `${rubric.name} · ${rubric.criteria.length} tiêu chí` }))]} />{needsRubric && <small>Chọn rubric dùng chung hoặc tạo rubric riêng.</small>}</label>
          <label className={`form-full ${styles.privateRubricToggle}`}>
            <input type="checkbox" checked={privateRubricEnabled} onChange={(event) => { const enabled = event.target.checked; setPrivateRubricEnabled(enabled); if (enabled) { setSelectedRubricId(""); if (!privateRubricCriteria.length) setPrivateRubricCriteria([newPrivateRubricCriterion()]); } }} />
            <span>Tạo rubric riêng</span>

          </label>
          {privateRubricEnabled && <div className={`form-full ${styles.privateRubricEditor}`}>

            <label className={styles.privateRubricName}>Tên rubric<input value={privateRubricName} onChange={(event) => setPrivateRubricName(event.target.value)} placeholder="Ví dụ: Bài nói về một trải nghiệm đáng nhớ" /></label>
            <div className={styles.privateRubricCriteria}>
              <div className={styles.privateRubricCriteriaHeader}>
                <div><strong>Tiêu chí và thang điểm</strong><small>Mỗi tiêu chí có nhiều mức đánh giá. Điểm tối đa được lấy từ mức cao nhất.</small></div>
                <button type="button" className={styles.privateRubricAddButton} onClick={() => setPrivateRubricCriteria((current) => [...current, newPrivateRubricCriterion()])}><Plus size={14} />Thêm tiêu chí</button>
              </div>
              {privateRubricCriteria.length > 0 ? <div className={styles.privateRubricRows}>
                {privateRubricCriteria.map((criterion, index) => <section className={styles.privateRubricCriterion} key={criterion.id}>
                  <header className={styles.privateRubricCriterionHeader}>
                    <span className={styles.privateRubricCriterionNumber}>{String(index + 1).padStart(2, "0")}</span>
                    <div className={styles.privateRubricCriterionFields}>
                      <input value={criterion.name} onChange={(event) => updatePrivateRubricCriterion(index, { name: event.target.value })} placeholder="Tên tiêu chí, ví dụ: Mạch lạc" aria-label={`Tên tiêu chí ${index + 1}`} />
                      <input value={criterion.description} onChange={(event) => updatePrivateRubricCriterion(index, { description: event.target.value })} placeholder="Mô tả ngắn tiêu chí (không bắt buộc)" aria-label={`Mô tả tiêu chí ${index + 1}`} />
                    </div>
                    <span className={styles.privateRubricCriterionMax}>Tối đa <b>{privateRubricMaxPoints(criterion).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</b> điểm</span>
                    <button type="button" className={styles.privateRubricRemoveButton} onClick={() => setPrivateRubricCriteria((current) => current.filter((_, rowIndex) => rowIndex !== index))} aria-label={`Xóa tiêu chí ${index + 1}`} title="Xóa tiêu chí"><Trash2 size={15} /></button>
                  </header>
                  <div className={styles.privateRubricLevels}>
                    <div className={styles.privateRubricLevelHeader}><span>Điểm</span><span>Mức đánh giá</span><span>Mô tả biểu hiện</span><span /></div>
                    {criterion.levels.map((level, levelIndex) => <div className={styles.privateRubricLevelRow} key={level.id}>
                      <input type="number" min="0" step="0.25" value={level.points} onChange={(event) => updatePrivateRubricLevel(index, levelIndex, { points: event.target.value })} aria-label={`Điểm mức ${levelIndex + 1} của tiêu chí ${index + 1}`} />
                      <input value={level.label} onChange={(event) => updatePrivateRubricLevel(index, levelIndex, { label: event.target.value })} placeholder="Ví dụ: Tốt" aria-label={`Tên mức ${levelIndex + 1} của tiêu chí ${index + 1}`} />
                      <input value={level.description} onChange={(event) => updatePrivateRubricLevel(index, levelIndex, { description: event.target.value })} placeholder="Mô tả năng lực ở mức điểm này" aria-label={`Mô tả mức ${levelIndex + 1} của tiêu chí ${index + 1}`} />
                      <button type="button" className={styles.privateRubricRemoveButton} disabled={criterion.levels.length <= 2} onClick={() => updatePrivateRubricCriterion(index, { levels: criterion.levels.filter((_, rowIndex) => rowIndex !== levelIndex) })} aria-label={`Xóa mức ${levelIndex + 1}`} title={criterion.levels.length <= 2 ? "Cần ít nhất hai mức điểm" : "Xóa mức điểm"}><Trash2 size={14} /></button>
                    </div>)}
                    <button type="button" className={styles.privateRubricAddLevelButton} disabled={criterion.levels.length >= 10} onClick={() => updatePrivateRubricCriterion(index, { levels: [...criterion.levels, { id: privateRubricId(), points: "", label: "", description: "" }] })}><Plus size={13} />Thêm mức điểm</button>
                  </div>
                </section>)}
              </div> : <div className={styles.privateRubricEmpty}>Thêm tiêu chí đầu tiên để bắt đầu xây dựng thang đánh giá.</div>}
              <div className={styles.privateRubricSummary}><span>{privateRubricCriteria.length} tiêu chí · {privateRubricCriteria.reduce((sum, criterion) => sum + criterion.levels.length, 0)} mức đánh giá</span><span>Tổng điểm tối đa <b>{privateRubricCriteria.reduce((sum, criterion) => sum + privateRubricMaxPoints(criterion), 0).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</b></span></div>
            </div>
          </div>}
          </div>
        </section>}
        {editor !== "new" && <section className={styles.editorSection}>
          <header className={styles.editorSectionHead}><h3>Trạng thái</h3></header>
          <div className={styles.editorSectionBody}>
          <label>Trạng thái<DropdownSelect ariaLabel="Trạng thái câu hỏi" name="status" defaultValue={editor.status} options={[{ value: "ACTIVE", label: "Đang sử dụng" }, { value: "INACTIVE", label: "Ngừng sử dụng" }]} /></label>
          </div>
        </section>}
        </div>
      </form>{!createFlow && editFooter}{createFlow && <Portal inline={createDialog}><footer className={`${styles.editorFooter} ${styles.editDrawerFooter} ${createDialog ? styles.createDialogFooter : styles.createFormFooter}`}>{standaloneAuthoringHref && !busy && <Link href={standaloneAuthoringHref} className="secondary-button">Mở trang soạn câu hỏi</Link>}<button type="button" className={`secondary-button ${styles.footerCancel}`} onClick={requestCloseEditor} disabled={busy}>Hủy</button><button type="submit" form="question-create-form" className="primary-button" disabled={busy || (configMode ? !selectedConfiguration : !formatCode || !selectedQuestionType)}>{busy ? <><LoaderCircle size={14} />Đang lưu</> : <><Plus size={14} />Tạo câu hỏi</>}</button></footer></Portal>}</section></div></Portal>}
    </div>;
  return embeddedExam ? pageContent : <WorkspacePageFrame active="questions" title={examTarget ? "Tạo câu hỏi cho đề" : "Kho câu hỏi"} hideSemesterSelector={Boolean(examTarget) || !createOnly}>{() => pageContent}</WorkspacePageFrame>;
}
export default function IndependentQuestionBank({ createOnly = false, examSectionId, ...examDialog }: ExamDialogProps & { createOnly?: boolean } = {}) {
  const { current } = useSubjectWorkspace();
  return <BankPageContent key={`${current?.id ?? "no-subject"}-${examSectionId ?? "bank"}`} current={current} createOnly={createOnly} examSectionId={examSectionId} {...examDialog} />;
}


export function ExamQuestionAuthoring({ formId, sectionId }: { formId: number; sectionId: number }) {
  const [target, setTarget] = useState<{ subject: Subject; exam: ExamQuestionTarget } | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<ExamBuilderTemplate>(`/api/v1/exam-forms/${formId}`),
      apiFetch<Subject[]>("/api/v1/subjects"),
    ]).then(([form, subjects]) => {
      if (!active) return;
      const section = form.parts.flatMap((part) => part.sections).find(({ id }) => id === sectionId);
      const subject = subjects.find(({ code }) => code === form.courseCode);
      if (!subject || !section || !form.semesterId) {
        setError("Không tìm thấy phần thi, môn học hoặc học kỳ của bộ đề.");
      } else if (isExamLocked(form.status ?? "DRAFT")) {
        setError("Bộ đề đang khóa chỉnh sửa.");
      } else {
        setTarget({ subject, exam: { formId, sectionId, semesterId: form.semesterId, allowedFormats: section.allowedQuestionTypeCodes?.length ? section.allowedQuestionTypeCodes : section.allowedQuestionFormats ?? [] } });
      }
    }).catch((cause) => { if (active) setError(errText(cause)); });
    return () => { active = false; };
  }, [formId, sectionId]);

  if (target) return <BankPageContent current={target.subject} createOnly examTarget={target.exam} />;
  return <main className="builder-loading">
    {error || "Đang mở trình soạn câu hỏi…"}
    {error && <button type="button" className="secondary-button" onClick={() => router.push(`/exam-forms/${formId}/configure`)}>Về cấu hình đề</button>}
  </main>;
}
