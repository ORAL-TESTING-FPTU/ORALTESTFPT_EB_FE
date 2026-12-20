"use client";
import IndependentQuestionBank from "@/components/question-bank/IndependentQuestionBank";
import Portal from "@/components/exam/Portal";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownWideNarrow,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  Clock3,
  FileQuestion,
  Filter,
  Image as ImageIcon,
  LoaderCircle,
  Pause,
  Plus,
  Play,
  Search,
  Settings2,
  SlidersHorizontal,
  Info,
  Target,
  Trash2,
  Upload,
  X,
} from "@/lib/icons";
import DropdownSelect, {
  type DropdownOption,
} from "@/components/DropdownSelect";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { ApiError, apiFetch } from "@/lib/api";
import {
  type BankUnit,
  labelForSkill,
  type Difficulty,
  type ItemType,
  type Question,
  type ResponseMode,
  type SkillTag,
} from "@/lib/questions";
import type {
  ExamTemplate,
  TemplateQuestion,
  TemplateQuestions,
} from "@/lib/templates";
import type { QuestionFormat, QuestionFormatGroup, QuestionFormatSnapshot, QuestionSkill } from "@/lib/question-formats";
import { partSkillLabels } from "@/lib/templates";
import { useSubjectWorkspace } from "@/lib/subject-workspace";

const difficultyText: Record<Difficulty, string> = {
  EASY: "Dễ",
  AVERAGE: "Trung bình",
  CHALLENGING: "Khó",
  VERY_CHALLENGING: "Rất khó",
};
const typeOptions = [
  "Tất cả dạng",
  "Điền từ",
  "Câu hỏi",
  "Bài viết",
  "Tái hiện",
  "Đóng vai",
  "Phỏng vấn",
];
const typeValues: Record<string, ItemType> = {
  "Điền từ": "BLANK",
  "Câu hỏi": "QUESTION",
  "Bài viết": "WRITING",
  "Tái hiện": "REPRODUCTION",
  "Đóng vai": "ROLE_PLAY",
  "Phỏng vấn": "FOLLOW_UP",
};
const skillOptions: DropdownOption[] = [
  { value: "READING", label: "Reading" },
  { value: "LISTENING", label: "Listening" },
  { value: "WRITING", label: "Writing" },
  { value: "SPEAKING", label: "Speaking" },
];
const responseOptions: DropdownOption[] = [
  { value: "WRITE", label: "Viết" },
  { value: "SPEAK_ALOUD", label: "Nói" },
];
type QuestionFormatConfig = (QuestionFormat & { groupCode?: string }) | QuestionFormatSnapshot;
function configuredSkill(format: QuestionFormatConfig | undefined, fallback: SkillTag): SkillTag {
  const skill = format?.primarySkill ?? format?.applicableSkills?.find((entry): entry is QuestionSkill => ["READING", "LISTENING", "WRITING", "SPEAKING"].includes(entry));
  if (skill === "READING" || skill === "LISTENING" || skill === "WRITING" || skill === "SPEAKING") return skill;
  if (skill === "GRAMMAR_VOCABULARY") return "GRAMMAR";
  return fallback;
}
function questionSkillForForm(skill: SkillTag, format: QuestionFormatConfig | undefined): SkillTag {
  if (skill === "READING" || skill === "LISTENING" || skill === "WRITING" || skill === "SPEAKING") {
    if (!format?.applicableSkills?.length || format.applicableSkills.includes(skill)) return skill;
  }
  return configuredSkill(format, "READING");
}
function legacyTypeForFormat(format: QuestionFormatConfig | undefined): ItemType {
  if (!format) return "QUESTION";
  const code = format.code.toUpperCase();
  if (code === "ROLE_PLAY") return "ROLE_PLAY";
  if (code === "FOLLOW_UP" || code === "INTERACTIVE_INTERVIEW" || code === "PAIRED_DISCUSSION") return "FOLLOW_UP";
  if (format.groupCode === "COMPLETION" || code.includes("GAP_FILL")) return "BLANK";
  if (format.groupCode === "WRITTEN_RESPONSE" || ["EMAIL", "ESSAY", "SUMMARY", "PARAGRAPH_WRITING", "ESSAY_WRITING", "SENTENCE_TRANSFORMATION"].includes(code)) return "WRITING";
  if (format.groupCode === "SPEAKING_SOLO" || ["SPEAKING_RECORDING", "LONG_TURN", "PICTURE_DESCRIPTION"].includes(code)) return "REPRODUCTION";
  return "QUESTION";
}
const difficultyOptions: DropdownOption[] = [
  { value: "EASY", label: "Dễ" },
  { value: "AVERAGE", label: "Trung bình" },
  { value: "CHALLENGING", label: "Khó" },
  { value: "VERY_CHALLENGING", label: "Rất khó" },
];
const errorText = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : e instanceof Error
      ? e.message
      : "Không thể kết nối đến API.";
const questionSaveErrorText = (e: unknown) => {
  if (e instanceof ApiError && e.status === 409) {
    if (/Exam form is INACTIVE/i.test(e.message)) {
      return "Câu hỏi đang gắn trực tiếp với bộ đề đã ngừng hoạt động nên hiện chưa thể chỉnh sửa tại đây. Hệ thống chưa tách câu hỏi dùng chung trong kho khỏi bản câu hỏi trong đề.";
    }
    if (/Exam form is SUBMITTED/i.test(e.message)) {
      return "Bộ đề đang chờ duyệt nên chưa thể chỉnh sửa. Hãy đợi kết quả duyệt rồi thử lại.";
    }
  }
  return errorText(e);
};
const AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
]);
const AUDIO_MAX_BYTES = 30 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const IMAGE_MAX_BYTES = 12 * 1024 * 1024;
type PendingAudio = { file: File; previewUrl: string };
type LibraryAudio = { id: number; url: string; fileName: string; contentType: string; byteSize: number; usageCount: number };
type PendingImage = { file: File; previewUrl: string };

function formatAudioTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function QuestionAudioPlayer({
  src,
  fileName,
  onReplace,
  onRemove,
}: {
  src: string;
  fileName: string;
  onReplace: () => void;
  onRemove?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, [src]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="question-audio-player">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        className="question-audio-play"
        type="button"
        aria-label={playing ? "Tạm dừng audio" : "Phát audio"}
        onClick={togglePlayback}
      >
        {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
      </button>
      <div className="question-audio-player-main">
        <div className="question-audio-player-title" title={fileName}>{fileName}</div>
        <input
          className="question-audio-progress"
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          aria-label="Tiến độ audio"
          disabled={!duration}
          onChange={(event) => {
            const time = Number(event.currentTarget.value);
            if (audioRef.current) audioRef.current.currentTime = time;
            setCurrentTime(time);
          }}
        />
        <div className="question-audio-player-times">
          <span>{formatAudioTime(currentTime)}</span>
          <span>{formatAudioTime(duration)}</span>
        </div>
      </div>
      <div className="question-audio-player-actions">
        <button type="button" className="question-audio-text-button" onClick={onReplace}>Thay tệp</button>
        {onRemove && <button type="button" className="question-audio-remove-button" onClick={onRemove}>Gỡ</button>}
      </div>
    </div>
  );
}

function questionFrom(item: TemplateQuestion): Question {
  return {
    id: String(item.id),
    number: `Q${String(item.itemNo).padStart(2, "0")}`,
    itemNo: item.itemNo,
    prompt: item.promptText ?? "(Chưa có nội dung câu hỏi)",
    type: item.type,
    typeLabel:
      Object.keys(typeValues).find((k) => typeValues[k] === item.type) ??
      "Câu hỏi",
    skill: item.skillTag,
    unit: item.unit?.unitNo ?? null,
    unitId: item.unit?.id ?? null,
    section: item.sectionCode,
    sectionId: item.sectionId,
    points: Number(item.maxPoints),
    difficulty: item.difficulty,
    responseMode: item.responseMode,
    answer: item.answerKeys[0]?.fullMarkAnswer ?? "",
    answerKeyId: item.answerKeys[0]?.id ?? null,
    questionType: item.questionType,
    questionFormatCode: item.questionFormatCode ?? null,
    questionFormatVersion: item.questionFormatVersion ?? null,
    questionFormatSnapshot: item.questionFormatSnapshot ?? null,
    blankPrefix: item.blankPrefix,
    blankLength: item.blankLength,
    wordTarget: item.wordTarget,
    responseTimeSec: item.responseTimeSec,
    target: item.target,
    scoringRuleId: item.scoringRuleId,
    imageUrl: item.imageUrl ?? null,
    audioUrl: item.audioUrl ?? null,
  };
}
type Row = {
  question: Question;
  formNo: string;
  partNo: number | null;
  partTitle: string | null;
  sectionId: number;
  templateSectionId: number | null;
  sectionLabel: string;
};

export function LegacyExamQuestionsPage() {
  const router = useRouter();
  const workspace = useSubjectWorkspace();
  const workspaceSubjectId = workspace.current?.id;
  const workspaceReady = !workspace.loading && workspace.current !== null;
  const hasSyncedUrl = useRef(false);
  const [templates, setTemplates] = useState<ExamTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [examFormId, setExamFormId] = useState("");
  const [data, setData] = useState<TemplateQuestions | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [units, setUnits] = useState<BankUnit[]>([]);
  const [formatGroups, setFormatGroups] = useState<QuestionFormatGroup[]>([]);
  const [questionFormatCode, setQuestionFormatCode] = useState("");
  const [questionFormatGroupCode, setQuestionFormatGroupCode] = useState("");
  const [questionSkill, setQuestionSkill] = useState<SkillTag>("READING");
  const [questionResponseMode, setQuestionResponseMode] = useState<ResponseMode>("WRITE");
  const [apiState, setApiState] = useState<
    "loading" | "connected" | "empty" | "error"
  >("loading");
  const [apiError, setApiError] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("Tất cả dạng");
  const [difficulty, setDifficulty] = useState("Tất cả mức độ");
  const [formatFilter, setFormatFilter] = useState("Tất cả dạng con");
  const [showFilters, setShowFilters] = useState(false);
  const [modalQuestion, setModalQuestion] = useState<Question | null | "new">(
    null,
  );
  const [pendingAudio, setPendingAudio] = useState<PendingAudio | null>(null);
  const [libraryAudios, setLibraryAudios] = useState<LibraryAudio[]>([]);
  const [selectedLibraryAudio, setSelectedLibraryAudio] = useState<LibraryAudio | null>(null);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [imageDragActive, setImageDragActive] = useState(false);
  const [imageUploadError, setImageUploadError] = useState("");
  const [imageViewerUrl, setImageViewerUrl] = useState<string | null>(null);
  const [audioDragActive, setAudioDragActive] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioUploadError, setAudioUploadError] = useState("");
  const [audioRemoved, setAudioRemoved] = useState(false);
  const [modalSaveError, setModalSaveError] = useState("");
  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [newFormId, setNewFormId] = useState("");
  const [newTemplateSection, setNewTemplateSection] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const selectedCatalogFormat = formatGroups.flatMap((group) => group.formats).find((format) => format.code === questionFormatCode);
  const selectedSavedFormat = modalQuestion !== null && modalQuestion !== "new" && modalQuestion.questionFormatSnapshot?.code === questionFormatCode ? modalQuestion.questionFormatSnapshot : undefined;
  const selectedQuestionFormat: QuestionFormatConfig | undefined = selectedSavedFormat ? { ...(selectedCatalogFormat ?? {}), ...selectedSavedFormat } as QuestionFormatConfig : selectedCatalogFormat;
  const selectedQuestionFormatGroup = formatGroups.find((group) => group.code === questionFormatGroupCode);
  const modalSectionId = modalQuestion === "new" ? newTemplateSection : String(modalQuestion !== null ? rows.find((row) => row.question.id === modalQuestion.id)?.templateSectionId ?? "" : "");
  const modalSection = data?.parts.flatMap((part) => part.sections).find((section) => String(section.id) === modalSectionId);
  const allowedFormatCodes = modalSection?.allowedQuestionTypeCodes ?? [];
  const activeFormatOptions = formatGroups.flatMap((group) => group.formats
    .filter((format) => format.isActive !== false && format.status !== "DRAFT")
    .map((format) => ({ value: format.code, label: `${group.label} · ${format.label}`, groupCode: group.code, groupLabel: group.label }))
  ).filter((format) => !allowedFormatCodes.length || allowedFormatCodes.includes(format.value));
  if (selectedQuestionFormat && !activeFormatOptions.some((format) => format.value === selectedQuestionFormat.code)) {
    const groupCode = selectedQuestionFormat.groupCode ?? "QUESTION_TYPE";
    const groupLabel = selectedQuestionFormatGroup?.label ?? groupCode;
    activeFormatOptions.push({ value: selectedQuestionFormat.code, label: `${groupLabel} · ${selectedQuestionFormat.label}`, groupCode, groupLabel });
  }
  const availableGroupOptions = formatGroups
    .filter((group) => activeFormatOptions.some((format) => format.groupCode === group.code))
    .map((group) => ({ value: group.code, label: group.label }));
  if (questionFormatGroupCode && !availableGroupOptions.some((group) => group.value === questionFormatGroupCode)) {
    availableGroupOptions.push({ value: questionFormatGroupCode, label: selectedQuestionFormatGroup?.label ?? selectedQuestionFormat?.groupCode ?? questionFormatGroupCode });
  }
  const formatsInSelectedGroup = activeFormatOptions.filter((format) => format.groupCode === questionFormatGroupCode);
  const permittedSkillOptions = selectedQuestionFormat?.applicableSkills?.length
    ? skillOptions.filter((option) => selectedQuestionFormat.applicableSkills?.includes(option.value as QuestionSkill))
    : skillOptions;
  const questionSkillOptions = permittedSkillOptions.some((option) => option.value === questionSkill)
    ? permittedSkillOptions
    : [...permittedSkillOptions, ...skillOptions.filter((option) => option.value === questionSkill)];
  useEffect(() => {
    if (!modalQuestion || !workspaceSubjectId) return;
    let active = true;
    apiFetch<{ data: LibraryAudio[] }>(`/api/v1/audio-library?subjectId=${workspaceSubjectId}`).then((result) => { if (active) setLibraryAudios(result.data); }).catch(() => { if (active) setLibraryAudios([]); });
    return () => { active = false; };
  }, [modalQuestion, workspaceSubjectId]);
  useEffect(() => {
    if (!pendingAudio) return;
    return () => URL.revokeObjectURL(pendingAudio.previewUrl);
  }, [pendingAudio]);
  useEffect(() => {
    if (!pendingImage) return;
    return () => URL.revokeObjectURL(pendingImage.previewUrl);
  }, [pendingImage]);
  useEffect(() => {
    if (!imageViewerUrl) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setImageViewerUrl(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [imageViewerUrl]);
  function chooseImageFile(file?: File) {
    if (!file) return;
    if (!IMAGE_MIME_TYPES.has(file.type)) {
      setImageUploadError("Tệp ảnh không đúng định dạng. Chọn JPG, PNG hoặc WebP.");
      if (modalQuestion && modalQuestion !== "new" && modalQuestion.imageUrl) setImageRemoved(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
      return;
    }
    if (!file.size || file.size > IMAGE_MAX_BYTES) {
      setImageUploadError("Ảnh phải có dung lượng từ 1 byte đến 12 MB.");
      if (modalQuestion && modalQuestion !== "new" && modalQuestion.imageUrl) setImageRemoved(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
      return;
    }
    setImageUploadError("");
    setImageRemoved(false);
    setModalSaveError("");
    setPendingImage({ file, previewUrl: URL.createObjectURL(file) });
    if (imageInputRef.current) imageInputRef.current.value = "";
  }
  function chooseAudioFile(file?: File) {
    if (!file) return;
    if (!AUDIO_MIME_TYPES.has(file.type)) {
      setPendingAudio(null);
      setAudioUploadError("Định dạng audio chưa được hỗ trợ. Chọn MP3, WAV, OGG, WebM hoặc MP4.");
      if (audioInputRef.current) audioInputRef.current.value = "";
      return;
    }
    if (!file.size || file.size > AUDIO_MAX_BYTES) {
      setPendingAudio(null);
      setAudioUploadError("Tệp audio phải có dung lượng từ 1 byte đến 30 MB.");
      if (audioInputRef.current) audioInputRef.current.value = "";
      return;
    }
    setAudioUploadError("");
    setAudioRemoved(false);
    setSelectedLibraryAudio(null);
    setModalSaveError("");
    setPendingAudio({ file, previewUrl: URL.createObjectURL(file) });
    if (audioInputRef.current) audioInputRef.current.value = "";
  }
  function closeQuestionModal() {
    setPendingImage(null);
    setImageRemoved(false);
    setImageDragActive(false);
    setImageUploadError("");
    setImageViewerUrl(null);
    setPendingAudio(null);
    setSelectedLibraryAudio(null);
    setAudioDragActive(false);
    setAudioUploading(false);
    setAudioUploadError("");
    setAudioRemoved(false);
    setSelectedLibraryAudio(null);
    setModalSaveError("");
    if (audioInputRef.current) audioInputRef.current.value = "";
    setModalQuestion(null);
  }
  function selectQuestionFormat(code: string) {
    setQuestionFormatCode(code);
    const catalogFormat = formatGroups.flatMap((group) => group.formats).find((format) => format.code === code);
    const savedFormat = modalQuestion !== null && modalQuestion !== "new" && modalQuestion.questionFormatSnapshot?.code === code ? modalQuestion.questionFormatSnapshot : undefined;
    const format: QuestionFormatConfig | undefined = savedFormat ?? catalogFormat;
    setQuestionFormatGroupCode(format?.groupCode ?? "");
    setQuestionSkill(configuredSkill(format, "READING"));
    setQuestionResponseMode(format?.responseMode ?? "WRITE");
  }
  function selectQuestionGroup(groupCode: string) {
    setQuestionFormatGroupCode(groupCode);
    setQuestionFormatCode("");
    setQuestionSkill("READING");
    setQuestionResponseMode("WRITE");
  }
  function openExistingQuestion(question: Question) {
    const catalogFormat = formatGroups.flatMap((group) => group.formats).find((format) => format.code === question.questionFormatCode);
    const format: QuestionFormatConfig | undefined = question.questionFormatSnapshot?.code === question.questionFormatCode ? question.questionFormatSnapshot : catalogFormat;
    setQuestionFormatCode(question.questionFormatCode ?? "");
    setQuestionFormatGroupCode(format?.groupCode ?? "");
    setQuestionSkill(questionSkillForForm(question.skill, format));
    setQuestionResponseMode(format?.responseMode ?? question.responseMode);
    setModalQuestion(question);
  }
  const loadTemplateList = useCallback(async () => {
    const [list, catalog] = await Promise.all([apiFetch<ExamTemplate[]>(`/api/v1/templates?subjectId=${workspaceSubjectId}`), apiFetch<QuestionFormatGroup[]>(`/api/v1/question-formats?subjectId=${workspaceSubjectId}`)]);
    setFormatGroups(catalog);
    const active = list.filter((t) => t.isActive && t.subjectId === workspaceSubjectId);
    setTemplates(active);
    return active;
  }, [workspaceSubjectId]);
  const loadTemplate = useCallback(async (id: number, formId: string) => {
    setApiState("loading");
    setApiError("");
    try {
      const suffix = formId ? `?examFormId=${formId}` : "";
      const result = await apiFetch<TemplateQuestions>(
        `/api/v1/templates/${id}/questions${suffix}`,
      );
      const templateUnits = await apiFetch<BankUnit[]>(
        `/api/v1/units?subjectId=${result.template.subjectId}`,
      );
      setData(result);
      const nextRows: Row[] = [];
      for (const part of result.parts) {
        for (const section of part.sections) {
          for (const x of section.items) {
            nextRows.push({
              question: questionFrom({ ...x, sectionCode: section.code }),
              formNo: x.examForm.formNo,
              partNo: part.partNo,
              partTitle: part.title,
              sectionId: x.sectionId,
              templateSectionId: section.id,
              sectionLabel: `${section.code} · ${section.title}`,
            });
          }
        }
      }
      for (const x of result.unlinkedItems) {
        nextRows.push({
          question: questionFrom(x),
          formNo: x.examForm.formNo,
          partNo: null,
          partTitle: null,
          sectionId: x.sectionId,
          templateSectionId: null,
          sectionLabel: x.sectionCode,
        });
      }
      setRows(nextRows);
      setQuestions(nextRows.map((r) => r.question));
      setUnits(templateUnits);
      setApiState(nextRows.length ? "connected" : "empty");
      return nextRows;
    } catch (e) {
      setApiState("error");
      setApiError(errorText(e));
      return [];
    }
  }, []);
  useEffect(() => {
    if (!workspaceReady) return;
    let live = true;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("templateId");
    const requestedForm = params.get("examFormId") ?? "";
    const timer = window.setTimeout(() => {
      void loadTemplateList()
        .then((list) => {
          if (!live) return;
          const chosen =
            list.find((t) => String(t.id) === requested) ?? list[0];
          if (chosen) {
            setTemplateId(String(chosen.id));
            setExamFormId(requestedForm);
            void loadTemplate(chosen.id, requestedForm);
          } else {
            setTemplateId("");
            setData(null);
            setRows([]);
            setQuestions([]);
            setApiState("empty");
          }
        })
        .catch((e) => {
          if (live) {
            setApiError(errorText(e));
            setApiState("error");
          }
        });
    }, 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [loadTemplateList, loadTemplate, workspaceSubjectId, workspaceReady]);
  useEffect(() => {
    if (!hasSyncedUrl.current) {
      hasSyncedUrl.current = true;
      return;
    }
    const params = new URLSearchParams();
    if (templateId) params.set("templateId", templateId);
    if (examFormId) params.set("examFormId", examFormId);
    const next = `/questions${params.size ? `?${params}` : ""}`;
    if (window.location.pathname + window.location.search !== next)
      router.replace(next, { scroll: false });
  }, [templateId, examFormId, router]);
  const currentTemplate =
    templates.find((t) => String(t.id) === templateId) ?? data?.template;
  const forms = data?.examForms ?? [];
  const sectionOptions = useMemo(
    () =>
      data?.parts.flatMap((p) =>
        p.sections.map((s) => ({
          value: String(s.id),
          label: `Part ${p.partNo} · ${s.code} · ${s.title}`,
        })),
      ) ?? [],
    [data],
  );
  const activeFilters = Boolean(
    query.trim() || type !== "Tất cả dạng" || difficulty !== "Tất cả mức độ" || formatFilter !== "Tất cả dạng con",
  );
  const visibleRows = useMemo(
    () =>
      rows.filter((r) => {
        const q = r.question;
        const text =
          `${q.prompt} ${q.number} ${q.skill} ${q.unit} ${r.formNo} ${r.sectionLabel}`
            .toLowerCase()
            .includes(query.trim().toLowerCase());
        return (
          text &&
          (type === "Tất cả dạng" || q.typeLabel === type) &&
          (difficulty === "Tất cả mức độ" || q.difficulty === difficulty) &&
          (formatFilter === "Tất cả dạng con" || q.questionFormatCode === formatFilter)
        );
      }),
    [rows, query, type, difficulty, formatFilter],
  );
  const totalPoints = questions.reduce((n, q) => n + q.points, 0);
  async function reload(): Promise<Row[]> {
    if (templateId) return loadTemplate(Number(templateId), examFormId);
    return [];
  }
  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    setModalSaveError("");
    setSaving(true);
    const fd = new FormData(event.currentTarget);
    const existing =
      modalQuestion && modalQuestion !== "new" ? modalQuestion : null;
    try {
      const formId = String(fd.get("examFormId") ?? newFormId);
      const catalogFormat = formatGroups.flatMap((group) => group.formats).find((entry) => entry.code === questionFormatCode);
      const savedFormat = existing?.questionFormatSnapshot?.code === questionFormatCode ? existing.questionFormatSnapshot : null;
      const format = savedFormat ? { ...(catalogFormat ?? {}), ...savedFormat } : catalogFormat;
      const imageRequired = Boolean(format?.mediaConfig?.image?.required || format?.requiresImage);
      const audioRequired = Boolean(format?.mediaConfig?.audio?.required || format?.requiresAudio);
      const imageFile = pendingImage?.file ?? fd.get("imageFile");
      const audioFile = pendingAudio?.file ?? fd.get("audioFile");
      const imageRemovedForSave = imageRemoved && !imageRequired;
      if (!questionFormatCode) throw new Error("Chọn dạng chi tiết cho câu hỏi.");
      const componentData = Object.fromEntries((format?.componentSchema ?? []).map((component) => [component.id, String(fd.get(`componentData_${component.id}`) ?? "")]));
      if (imageRequired && (!existing?.imageUrl || imageRemovedForSave) && !(imageFile instanceof File && imageFile.size > 0)) {
        setImageUploadError("Dạng câu hỏi này bắt buộc phải có ảnh.");
        throw new Error("Dạng này yêu cầu tải ảnh lên.");
      }
      if (audioRequired && (!existing?.audioUrl || audioRemoved) && !(audioFile instanceof File && audioFile.size > 0) && !selectedLibraryAudio) {
        setAudioUploadError("Câu hỏi này bắt buộc phải có tệp audio.");
        throw new Error("Dạng này yêu cầu tải audio lên.");
      }
      const templateSectionId = String(
        fd.get("templateSectionId") ?? newTemplateSection,
      );
      let targetSectionId = existing?.sectionId ?? 0;
      if (!existing) {
        const sec = data.parts
          .flatMap((p) => p.sections)
          .find((s) => String(s.id) === templateSectionId);
        const real = sec?.examSections.find(
          (s) => String(s.examFormId) === formId,
        );
        if (!real)
          throw new Error("Chọn section thuộc bộ đề cần thêm câu hỏi.");
        targetSectionId = real.id;
      }
      const unitNo = Number(fd.get("unit"));
      const body = {
        itemNo:
          existing?.itemNo ??
          Math.max(
            0,
            ...rows
              .filter((r) => r.sectionId === targetSectionId)
              .map((r) => r.question.itemNo),
          ) + 1,
        type: legacyTypeForFormat(format),
        skillTag: String(fd.get("skill")) as SkillTag,
        responseMode: (format?.responseMode ?? String(fd.get("responseMode"))) as ResponseMode,
        promptText: String(fd.get("prompt")),
        maxPoints: Number(fd.get("points")),
        difficulty: String(fd.get("difficulty")) as Difficulty,
        unitId: units.find((u) => u.unitNo === unitNo)?.id ?? null,
        questionType: existing?.questionType ?? null,
        questionFormatCode: questionFormatCode || null,
        componentData,
        blankPrefix: existing?.blankPrefix ?? null,
        blankLength: existing?.blankLength ?? null,
        wordTarget: existing?.wordTarget ?? null,
        responseTimeSec: existing?.responseTimeSec ?? null,
        target: existing?.target ?? null,
        scoringRuleId: existing?.scoringRuleId ?? null,
        ...(selectedLibraryAudio ? { audioUrl: selectedLibraryAudio.url } : {}),
      };
      const saved = existing
        ? await apiFetch<{ id: number }>(`/api/v1/items/${existing.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
        : await apiFetch<{ id: number }>(
            `/api/v1/sections/${targetSectionId}/items`,
            { method: "POST", body: JSON.stringify(body) },
          );
      const answer = String(fd.get("answer") ?? "").trim();
      const selectedTemplateSection = data.parts.flatMap((part) => part.sections).find((section) => String(section.id) === templateSectionId);
      let persistedQuestion: Question = {
        id: String(saved.id),
        number: existing?.number ?? `Q${String(body.itemNo).padStart(2, "0")}`,
        itemNo: body.itemNo,
        prompt: body.promptText,
        type: body.type,
        typeLabel: Object.keys(typeValues).find((label) => typeValues[label] === body.type) ?? "Câu hỏi",
        skill: body.skillTag,
        unit: units.find((unit) => unit.unitNo === unitNo)?.unitNo ?? existing?.unit ?? null,
        unitId: body.unitId,
        section: existing?.section ?? selectedTemplateSection?.code ?? "",
        sectionId: targetSectionId,
        points: body.maxPoints,
        difficulty: body.difficulty,
        responseMode: body.responseMode,
        answer,
        answerKeyId: existing?.answerKeyId ?? null,
        questionType: existing?.questionType ?? null,
        questionFormatCode: questionFormatCode || null,
        componentData,
        blankPrefix: existing?.blankPrefix ?? null,
        blankLength: existing?.blankLength ?? null,
        wordTarget: existing?.wordTarget ?? null,
        responseTimeSec: existing?.responseTimeSec ?? null,
        target: existing?.target ?? null,
        scoringRuleId: existing?.scoringRuleId ?? null,
        imageUrl: existing?.imageUrl ?? null,
        audioUrl: selectedLibraryAudio?.url ?? existing?.audioUrl ?? null,
      };
      if (!existing) setModalQuestion(persistedQuestion);
      let mediaError = "";
      let audioUploadFailed = false;
      let imageUploadFailed = false;
      for (const kind of ["image", "audio"] as const) {
        const file = kind === "audio" ? audioFile : imageFile;
        if (kind === "audio" && selectedLibraryAudio) continue;
        const currentUrl = kind === "image" ? existing?.imageUrl : existing?.audioUrl;
        const remove = kind === "image" ? fd.get("removeImage") === "on" : audioRemoved;
        if (file instanceof File && file.size > 0) {
          if (kind === "audio") setAudioUploading(true);
          try {
            const uploadPath = "/api/v1/items/" + saved.id + "/media/" + kind + (kind === "audio" ? "?fileName=" + encodeURIComponent(file.name) : "");
            const response = await fetch(uploadPath, {
              method: "PUT",
              headers: { "Content-Type": file.type },
              body: file,
            });
            if (!response.ok) {
              if (kind === "audio") {
                mediaError = `Tải audio thất bại (HTTP ${response.status}). Audio đã lưu vẫn được giữ; hãy thử lại.`;
                audioUploadFailed = true;
              } else {
                mediaError = `Không thể tải ảnh lên (HTTP ${response.status}). Ảnh hiện tại vẫn được giữ; hãy kiểm tra định dạng và thử lại.`;
                imageUploadFailed = true;
              }
            }
          } catch {
            if (kind === "audio") {
              mediaError = "Không thể kết nối để tải audio. Audio đã lưu vẫn được giữ; hãy thử lại.";
              audioUploadFailed = true;
            } else {
              mediaError = "Không thể kết nối để tải ảnh lên. Ảnh hiện tại vẫn được giữ; hãy thử lại.";
              imageUploadFailed = true;
            }
          } finally {
            if (kind === "audio") setAudioUploading(false);
          }
        } else if (currentUrl && remove) {
          const response = await fetch("/api/v1/items/" + saved.id + "/media/" + kind, { method: "DELETE" });
          if (!response.ok) {
            if (kind === "audio") {
              mediaError = `Không thể gỡ audio (HTTP ${response.status}). Audio đã lưu vẫn được giữ.`;
              audioUploadFailed = true;
            } else {
              mediaError = `Không thể gỡ ảnh (HTTP ${response.status}). Ảnh hiện tại vẫn được giữ.`;
              imageUploadFailed = true;
            }
          }
        }
        if (mediaError) break;
      }
      if (existing?.answerKeyId) {
        if (answer) {
          await apiFetch(`/api/v1/answer-keys/${existing.answerKeyId}`, {
            method: "PATCH",
            body: JSON.stringify({ fullMarkAnswer: answer }),
          });
        } else {
          await apiFetch(`/api/v1/answer-keys/${existing.answerKeyId}`, {
            method: "DELETE",
          });
          persistedQuestion = { ...persistedQuestion, answerKeyId: null };
        }
      } else if (answer) {
        const answerKey = await apiFetch<{ id: number }>(`/api/v1/items/${saved.id}/answer-keys`, {
          method: "POST",
          body: JSON.stringify({ fullMarkAnswer: answer }),
        });
        persistedQuestion = { ...persistedQuestion, answerKeyId: answerKey.id };
      }
      persistedQuestion = { ...persistedQuestion, answer };
      const refreshedRows = await reload();
      if (audioUploadFailed || imageUploadFailed) {
        const refreshedQuestion = refreshedRows.find((row) => row.question.id === String(saved.id))?.question;
        setModalQuestion(refreshedQuestion ?? persistedQuestion);
        if (imageUploadFailed) {
          setPendingImage(null);
          setImageRemoved(false);
          setImageUploadError(mediaError);
        }
        if (audioUploadFailed) {
        if (audioInputRef.current) audioInputRef.current.value = "";
        setPendingAudio(null);
        setAudioRemoved(false);
        setAudioUploadError(mediaError);
        }
        return;
      }
      closeQuestionModal();
      setNotice(
        mediaError
          ? `Đã lưu câu hỏi, nhưng tải media thất bại. Mở lại câu hỏi để thử lại. ${mediaError}`
          : existing ? "Đã cập nhật câu hỏi." : "Đã thêm câu hỏi vào bộ đề.",
      );
    } catch (e) {
      const message = questionSaveErrorText(e);
      setApiError(message);
      setModalSaveError(message);
      setNotice(`Không lưu được: ${message}`);
    } finally {
      setSaving(false);
      window.setTimeout(() => setNotice(""), 4000);
    }
  }
  async function deleteQuestion(q: Question) {
    setDeleting(true);
    try {
      await apiFetch(`/api/v1/items/${q.id}`, { method: "DELETE" });
      await reload();
      setPendingDelete(null);
      setNotice(`Đã xóa ${q.number}.`);
    } catch (e) {
      setApiError(errorText(e));
    } finally {
      setDeleting(false);
    }
  }
  const visibleBySection = (sectionId: number) =>
    visibleRows.filter((r) => r.templateSectionId === sectionId);
  function renderRow(row: Row) {
    const q = row.question;
    return (
      <tr key={q.id}>
        <td className="check-col">
          <input type="checkbox" aria-label={`Chọn ${q.number}`} />
        </td>
        <td>
          <button className="question-cell" onClick={() => openExistingQuestion(q)}>
            <span>
              <b>{q.prompt}</b>
              <small>
                {q.number} <span>·</span> {row.formNo}
              </small>
            </span>
          </button>
        </td>
        <td>
          <span className={`type-pill ${q.type.toLowerCase()}`}>
            {q.typeLabel}
          </span>
        </td>
        <td>
          <span className="unit-chip" title={q.questionFormatCode ?? "Chưa chọn dạng con"}>
            {formatGroups.flatMap((group) => group.formats).find((format) => format.code === q.questionFormatCode)?.label ?? "—"}
          </span>
        </td>
        <td>
          <span className="skill-label">
            <i className={`skill-dot ${q.skill.toLowerCase()}`} />
            {labelForSkill(q.skill)}
          </span>
        </td>
        <td>
          <span className="unit-chip">
            {q.unit === null ? "—" : `U${q.unit}`}
          </span>
        </td>
        <td>
          {q.difficulty ? (
            <span className={`difficulty ${q.difficulty.toLowerCase()}`}>
              <i />
              {difficultyText[q.difficulty]}
            </span>
          ) : (
            <span>—</span>
          )}
        </td>
        <td>
          <b className="points">{q.points}</b>
          <span className="point-unit"> điểm</span>
        </td>
        <td>
          <div className="row-actions">
            <button
              aria-label={`Sửa ${q.number}`}
              onClick={() => openExistingQuestion(q)}
            >
              <Settings2 size={15} />
            </button>
            <button
              aria-label={`Xóa ${q.number}`}
              onClick={() => setPendingDelete(q)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </td>
      </tr>
    );
  }
  if (!workspaceReady) {
    return (
      <WorkspacePageFrame active="questions" title="Kho câu hỏi">
        {() => <div className="content-wrap"><div className="empty-state">Đang tải không gian môn học...</div></div>}
      </WorkspacePageFrame>
    );
  }

  return (
    <WorkspacePageFrame active="questions" title="Kho câu hỏi">
      {() => (
        <div className="content-wrap question-bank-workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                {currentTemplate
                  ? `${currentTemplate.subject.code} · ${currentTemplate.code}`
                  : "KHO CÂU HỎI"}
                <span className="eyebrow-separator">/</span>QUẢN LÝ NỘI DUNG
              </div>
              <h1>Kho câu hỏi</h1>
              <p>
                Khám phá câu hỏi theo cấu trúc template và các bộ đề liên kết.
              </p>
            </div>
            <div className="heading-actions">
              <DropdownSelect
                className="dropdown-form-picker"
                ariaLabel="Chọn template"
                value={templateId}
                options={templates.map((t) => ({
                  value: String(t.id),
                  label: `${t.code} – ${t.name}`,
                }))}
                onChange={(v) => {
                  setTemplateId(v);
                  setExamFormId("");
                  void loadTemplate(Number(v), "");
                }}
              />
              <DropdownSelect
                className="dropdown-form-picker"
                ariaLabel="Lọc theo bộ đề"
                value={examFormId}
                options={[
                  { value: "", label: "Tất cả bộ đề" },
                  ...forms.map((f) => ({
                    value: String(f.id),
                    label: `${f.formNo} · ${f.title}`,
                  })),
                ]}
                onChange={(v) => {
                  setExamFormId(v);
                  if (templateId) void loadTemplate(Number(templateId), v);
                }}
              />
              <button className="secondary-button">
                <Clock3 size={15} />
                Lịch sử thay đổi
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  setNewFormId(examFormId || String(forms[0]?.id ?? ""));
                  const firstSectionId = String(sectionOptions[0]?.value ?? "");
                  setNewTemplateSection(firstSectionId);
                  const firstSection = data?.parts.flatMap((p) => p.sections).find((section) => String(section.id) === firstSectionId);
                  selectQuestionFormat(firstSection?.allowedQuestionTypeCodes?.[0] ?? "");
                  setModalQuestion("new");
                }}
                disabled={!forms.length || apiState === "loading"}
              >
                <Plus size={17} />
                Tạo câu hỏi
              </button>
            </div>
          </div>
          {!forms.length && currentTemplate && (
            <div className="settings-note">
              Template chưa có bộ đề.{" "}
              <button
                className="text-action"
                onClick={() =>
                  router.push(`/exam-forms?templateId=${currentTemplate.id}`)
                }
              >
                Tạo bộ đề từ template →
              </button>
            </div>
          )}
          {apiError && (
            <div className="api-error" role="alert">
              {apiError}
            </div>
          )}
          <div className="demo-banner">
            <div className="demo-badge">
              <Info size={14} />
              Kết nối backend
            </div>
            <span>
              {currentTemplate
                ? `${currentTemplate.subject.code} · ${currentTemplate.code} · ${forms.length} bộ đề liên kết.`
                : "Chọn template để duyệt câu hỏi."}
            </span>
            <button onClick={() => void reload()}>
              <span
                className={`connection-dot ${apiState === "connected" ? "online" : apiState === "error" ? "offline" : ""}`}
              />
              {apiState === "connected"
                ? "API đã kết nối"
                : apiState === "loading"
                  ? "Đang tải"
                  : apiState === "empty"
                    ? "Chưa có câu hỏi"
                    : "Thử kết nối lại"}
              <ArrowUpRight size={13} />
            </button>
          </div>
          <section className="stats-grid">
            <article className="stat-card">
              <div className="stat-top">
                Tổng câu hỏi
                <FileQuestion size={17} />
              </div>
              <div className="stat-value">{questions.length}</div>
              <div className="stat-foot">
                {examFormId
                  ? (forms.find((f) => String(f.id) === examFormId)?.formNo ??
                    "Bộ đề đang chọn")
                  : "Tất cả bộ đề"}
              </div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Dạng câu hỏi
                <Target size={17} />
              </div>
              <div className="stat-value">
                {new Set(questions.map((q) => q.type)).size}
              </div>
              <div className="stat-foot">Trong template hiện tại</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Kỹ năng
                <Activity size={17} />
              </div>
              <div className="stat-value">
                {new Set(questions.map((q) => q.skill)).size}
              </div>
              <div className="stat-foot">Phân bổ kỹ năng</div>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                Tổng điểm
                <Boxes size={17} />
              </div>
              <div className="stat-value">
                {totalPoints.toLocaleString("vi-VN")}
              </div>
              <div className="stat-foot">Tổng điểm câu hỏi</div>
            </article>
          </section>
          <section className="question-panel question-bank-panel">
            <div className="panel-heading">
              <div>
                <div className="panel-title-line">
                  <h2>Câu hỏi theo cấu trúc template</h2>
                  <span className="count-pill">{visibleRows.length}</span>
                </div>
                <p>
                  {currentTemplate
                    ? `${currentTemplate.subject.code} · ${currentTemplate.code} · ${currentTemplate.name}`
                    : "Chưa chọn template"}
                </p>
              </div>
              <div className="panel-tools">
                <label className="table-search">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm nội dung, kỹ năng"
                  />
                </label>
                <button
                  className={`filter-button ${showFilters ? "selected" : ""}`}
                  onClick={() => setShowFilters(!showFilters)}
                >
                  <SlidersHorizontal size={16} />
                  Bộ lọc
                  {(type !== "Tất cả dạng" ||
                    difficulty !== "Tất cả mức độ" || formatFilter !== "Tất cả dạng con") && (
                    <span className="filter-count">
                      {Number(type !== "Tất cả dạng") +
                        Number(difficulty !== "Tất cả mức độ") + Number(formatFilter !== "Tất cả dạng con")}
                    </span>
                  )}
                </button>
                <button className="sort-button" aria-label="Sắp xếp">
                  <ArrowDownWideNarrow size={16} />
                </button>
              </div>
            </div>
            {showFilters && (
              <div className="filter-row">
                <label>
                  <span>Dạng câu hỏi</span>
                  <DropdownSelect
                    className="dropdown-filter"
                    ariaLabel="Lọc theo dạng câu hỏi"
                    value={type}
                    options={typeOptions.map((x) => ({ value: x, label: x }))}
                    onChange={setType}
                  />
                </label>
                <label>
                  <span>Dạng con</span>
                  <DropdownSelect className="dropdown-filter" ariaLabel="Lọc theo dạng con" value={formatFilter} options={[{ value: "Tất cả dạng con", label: "Tất cả dạng con" }, ...formatGroups.flatMap((group) => group.formats.map((format) => ({ value: format.code, label: `${group.label} · ${format.label}` })))]} onChange={setFormatFilter} />
                </label>
                <label>
                  <span>Độ khó</span>
                  <DropdownSelect
                    className="dropdown-filter"
                    ariaLabel="Lọc theo độ khó"
                    value={difficulty}
                    options={[
                      { value: "Tất cả mức độ", label: "Tất cả mức độ" },
                      ...difficultyOptions,
                    ]}
                    onChange={setDifficulty}
                  />
                </label>
                <button
                  className="reset-filter"
                  onClick={() => {
                    setQuery("");
                    setType("Tất cả dạng");
                    setDifficulty("Tất cả mức độ");
                    setFormatFilter("Tất cả dạng con");
                  }}
                >
                  Xóa bộ lọc
                </button>
                <span className="filter-icon">
                  <Filter size={15} /> Lọc danh sách
                </span>
              </div>
            )}
            <div className="template-question-groups">
              {data?.parts.map((part) => {
                const partRows = visibleRows.filter(
                  (r) => r.partNo === part.partNo,
                );
                if (activeFilters && !partRows.length) return null;
                const isCollapsed = collapsed.includes(part.id);
                const count = rows.filter(
                  (r) => r.partNo === part.partNo,
                ).length;
                const points = rows
                  .filter((r) => r.partNo === part.partNo)
                  .reduce((a, r) => a + r.question.points, 0);
                return (
                  <section className="template-question-part" key={part.id}>
                    <button
                      className={`template-question-part-heading ${isCollapsed ? "is-collapsed" : "is-expanded"}`}
                      aria-expanded={!isCollapsed}
                      onClick={() =>
                        setCollapsed((prev) =>
                          isCollapsed
                            ? prev.filter((x) => x !== part.id)
                            : [...prev, part.id],
                        )
                      }
                    >
                      <ChevronDown
                        className={isCollapsed ? "collapsed" : ""}
                        size={17}
                      />
                      <span>
                        <b>
                          <span className="template-part-index">Part {part.partNo}</span>
                          <span>{part.title}</span>
                        </b>
                        <small>
                          {partSkillLabels[part.skill]} · {count} câu · {points}{" "}
                          điểm
                        </small>
                      </span>
                    </button>
                    {!isCollapsed &&
                      part.sections.map((sec) => {
                        const sectionRows = visibleBySection(sec.id);
                        if (activeFilters && !sectionRows.length) return null;
                        return (
                          <div
                            className="template-question-section"
                            key={sec.id}
                          >
                            <h3>
                              {sec.code} · {sec.title}
                              <span>{sectionRows.length} câu</span>
                            </h3>
                            <div className="table-scroll">
                              <table className="mobile-card-table question-table">
                                <thead>
                                  <tr>
                                    <th className="check-col">
                                      <input
                                        type="checkbox"
                                        aria-label="Chọn tất cả"
                                      />
                                    </th>
                                    <th>CÂU HỎI</th>
                                    <th>DẠNG</th>
                                    <th>DẠNG CON</th>
                                    <th>KỸ NĂNG</th>
                                    <th>UNIT</th>
                                    <th>ĐỘ KHÓ</th>
                                    <th>ĐIỂM</th>
                                    <th>
                                      <span className="sr-only">Thao tác</span>
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {sectionRows.map(renderRow)}
                                  {!sectionRows.length && (
                                    <tr>
                                      <td colSpan={9}>
                                        <div className="detail-empty">
                                          {activeFilters
                                            ? "Không có câu hỏi phù hợp."
                                            : "Chưa có câu hỏi"}
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                  </section>
                );
              })}
              {data &&
                data.unlinkedItems.length > 0 &&
                (!activeFilters ||
                  visibleRows.some((r) => r.partNo === null)) && (
                  <section className="template-question-part">
                    <div className="template-question-part-heading unlinked">
                      <span>
                        <b>Câu hỏi chưa gắn part</b>
                        <small>
                          {visibleRows.filter((r) => r.partNo === null).length}{" "}
                          câu
                        </small>
                      </span>
                    </div>
                    <div className="table-scroll">
                      <table className="mobile-card-table question-table">
                        <thead>
                          <tr>
                            <th className="check-col">
                              <span className="sr-only">Chọn</span>
                            </th>
                            <th>CÂU HỎI</th>
                            <th>DẠNG</th>
                            <th>DẠNG CON</th>
                            <th>KỸ NĂNG</th>
                            <th>UNIT</th>
                            <th>ĐỘ KHÓ</th>
                            <th>ĐIỂM</th>
                            <th>
                              <span className="sr-only">Thao tác</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRows
                            .filter((r) => r.partNo === null)
                            .map((r) => renderRow(r))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              {apiState === "loading" && (
                <div className="empty-state">Đang tải câu hỏi...</div>
              )}
              {apiState === "error" && (
                <div className="empty-state">
                  Không tải được dữ liệu template.
                </div>
              )}
              {data && activeFilters && !visibleRows.length && (
                <div className="empty-state">
                  <Search size={20} />
                  <b>Không tìm thấy câu hỏi</b>
                  <span>Thử từ khóa khác hoặc xóa bộ lọc.</span>
                </div>
              )}
              {data && !rows.length && apiState === "empty" && (
                <div className="empty-state">
                  Các part và section trong template chưa có câu hỏi.
                </div>
              )}
            </div>
            <div className="table-footer">
              <span>
                Hiển thị <b>{visibleRows.length}</b> trong{" "}
                <b>{questions.length}</b> câu hỏi
              </span>
              <span>
                Template: <b>{currentTemplate?.code ?? "—"}</b>
              </span>
            </div>
          </section>
          <footer className="page-footer">
            <span>
              © 2026 OralBank <i />
              Kho câu hỏi
            </span>
            <span>
              <span
                className={`footer-status ${apiState === "connected" ? "online" : ""}`}
              />
              {apiState === "connected"
                ? "Dữ liệu trực tiếp từ BE"
                : "Kết nối backend"}
            </span>
          </footer>
          {modalQuestion !== null && (
            <Portal><div
              className="modal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeQuestionModal();
              }}
            >
              <form className="question-modal" onSubmit={saveQuestion}>
                <div className="modal-header">
                  <div>
                    <span className="modal-kicker">
                      {modalQuestion === "new"
                        ? "THÊM VÀO TEMPLATE"
                        : `CHỈNH SỬA · ${modalQuestion.number}`}
                    </span>
                    <h2>
                      {modalQuestion === "new"
                        ? "Tạo câu hỏi mới"
                        : "Cập nhật câu hỏi"}
                    </h2>
                    <p>Câu hỏi được lưu trong section của bộ đề đã chọn.</p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={closeQuestionModal}
                    aria-label="Đóng"
                  >
                    <X size={18} />
                  </button>
                </div>
                {modalSaveError && <div className="question-save-error" role="alert">{modalSaveError}</div>}
                <div className="form-grid">
                  {modalQuestion === "new" && (
                    <>
                      <label className="form-full">
                        Bộ đề
                        <DropdownSelect
                          value={newFormId}
                          name="examFormId"
                          className="dropdown-field"
                          ariaLabel="Bộ đề câu hỏi"
                          options={(examFormId
                            ? forms.filter((f) => String(f.id) === examFormId)
                            : forms
                          ).map((f) => ({
                            value: String(f.id),
                            label: `${f.formNo} · ${f.title}`,
                          }))}
                          onChange={setNewFormId}
                        />
                      </label>
                      <label className="form-full">
                        Template section
                        <DropdownSelect
                          value={newTemplateSection}
                          name="templateSectionId"
                          className="dropdown-field"
                          ariaLabel="Template section"
                          options={sectionOptions}
                          onChange={(value) => {
                            setNewTemplateSection(value);
                            const section = data?.parts.flatMap((p) => p.sections).find((entry) => String(entry.id) === value);
                            selectQuestionFormat(section?.allowedQuestionTypeCodes?.[0] ?? "");
                          }}
                        />
                      </label>
                    </>
                  )}
                  <label className="form-full">
                    Nội dung câu hỏi
                    <textarea
                      name="prompt"
                      required
                      rows={3}
                      defaultValue={
                        modalQuestion !== "new" ? modalQuestion.prompt : ""
                      }
                    />
                  </label>
                  {(() => {
                    const catalogFormat = formatGroups.flatMap((group) => group.formats).find((format) => format.code === questionFormatCode);
                    const savedFormat = modalQuestion !== "new" && modalQuestion.questionFormatSnapshot?.code === questionFormatCode ? modalQuestion.questionFormatSnapshot : null;
                    const selectedFormat = savedFormat ? { ...(catalogFormat ?? {}), ...savedFormat } : catalogFormat;
                    const imageRequiredForFormat = Boolean(selectedFormat?.mediaConfig?.image?.required || selectedFormat?.requiresImage);
                    const audioRequiredForFormat = Boolean(selectedFormat?.mediaConfig?.audio?.required || selectedFormat?.requiresAudio);
                    const savedImageUrl = modalQuestion !== "new" ? modalQuestion.imageUrl : null;
                    const imageSource = pendingImage?.previewUrl ?? (imageRemoved && !imageRequiredForFormat ? null : savedImageUrl);
                    const showImage = Boolean(selectedFormat?.mediaConfig?.image?.enabled || selectedFormat?.requiresImage || savedImageUrl || pendingImage || imageUploadError);
                    const showAudio = Boolean(selectedFormat?.mediaConfig?.audio?.enabled || selectedFormat?.requiresAudio || (modalQuestion !== "new" && modalQuestion.audioUrl));
                    const savedAudioUrl = modalQuestion !== "new" ? modalQuestion.audioUrl : null;
                    const audioSource = pendingAudio?.previewUrl ?? (audioRemoved ? null : selectedLibraryAudio?.url ?? savedAudioUrl);
                    const audioFileName = pendingAudio?.file.name ?? selectedLibraryAudio?.fileName ?? (savedAudioUrl ? "Audio hiện tại" : "");
                    return (showImage || showAudio) ? <section className={`form-full question-media-fields ${showImage && showAudio ? "is-paired" : "is-single"} ${showAudio && !showImage ? "is-audio-only" : ""} ${showImage && !showAudio ? "is-image-only" : ""}`} aria-label="Ảnh và audio câu hỏi">
                      {showImage && <div className="question-media-field question-image-field">
                      <input ref={imageInputRef} id="question-image" className="sr-only" name="imageFile" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseImageFile(event.currentTarget.files?.[0])} />
                      {savedImageUrl && <input className="sr-only" type="checkbox" name="removeImage" checked={imageRemoved && !imageRequiredForFormat} onChange={(event) => setImageRemoved(event.currentTarget.checked)} />}
                      <div className="question-image-header">
                        <label className="question-audio-label" htmlFor="question-image"><span>Ảnh câu hỏi{imageRequiredForFormat ? <b aria-hidden="true">*</b> : null}</span></label>
                        <div className="question-image-actions">
                          {!imageRequiredForFormat && savedImageUrl && !pendingImage && !imageRemoved && <button type="button" className="question-image-remove-button" onClick={() => setImageRemoved(true)}>Gỡ ảnh</button>}
                        </div>
                      </div>
                      {imageSource ? (
                        <div className="question-image-preview-frame">
                          <button type="button" className="question-image-preview" onClick={() => setImageViewerUrl(imageSource)} aria-label="Xem ảnh câu hỏi">
                            <img className="question-image-preview-content" src={imageSource} alt="" />
                          </button>
                          <button
                            type="button"
                            className="question-image-replace-overlay"
                            aria-label="Thay ảnh câu hỏi"
                            title="Thay ảnh · JPG, PNG hoặc WebP · Tối đa 12 MB"
                            onClick={() => {
                              imageInputRef.current?.click();
                            }}
                          >
                            <span><Upload size={14} />Thay ảnh</span>
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`question-image-dropzone${imageDragActive ? " is-dragging" : ""}`}
                          onDragEnter={(event) => { event.preventDefault(); setImageDragActive(true); }}
                          onDragOver={(event) => { event.preventDefault(); setImageDragActive(true); }}
                          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setImageDragActive(false); }}
                          onDrop={(event) => { event.preventDefault(); setImageDragActive(false); chooseImageFile(event.dataTransfer.files[0]); }}
                        >
                          <span className="question-image-empty-copy"><ImageIcon size={18} /><span>{imageRemoved ? "Ảnh hiện tại sẽ được gỡ khi lưu" : "Kéo thả ảnh vào đây hoặc"}</span></span>
                          <label className="question-image-choose-button" htmlFor="question-image" title="JPG, PNG hoặc WebP · Tối đa 12 MB"><Upload size={14} />Chọn ảnh</label>
                          {imageRemoved && <button type="button" className="question-image-remove-button" onClick={() => setImageRemoved(false)}>Hoàn tác</button>}
                        </div>
                      )}
                      {!imageSource && <p className="question-media-help">JPG, PNG hoặc WebP · Tối đa 12 MB</p>}
                      {imageUploadError && <p className="question-image-error" role="alert">{imageUploadError}</p>}
                      {imageViewerUrl && <div className="question-image-lightbox" role="presentation" onClick={() => setImageViewerUrl(null)}>
                        <div className="question-image-lightbox-content" role="dialog" aria-modal="true" aria-label="Xem ảnh câu hỏi" onClick={(event) => event.stopPropagation()}>
                          <button type="button" className="question-image-lightbox-close" onClick={() => setImageViewerUrl(null)} aria-label="Đóng ảnh"><X size={18} /></button>
                          <img src={imageViewerUrl} alt="Ảnh câu hỏi kích thước lớn" />
                        </div>
                      </div>}
                    </div>}
                    {showAudio && <div className="question-media-field question-audio-field">
                      <label className="question-audio-label" htmlFor="question-audio"><span>Audio câu hỏi{audioRequiredForFormat ? <b aria-hidden="true">*</b> : null}</span></label>
                      <input
                        ref={audioInputRef}
                        id="question-audio"
                        name="audioFile"
                        type="file"
                        accept="audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4"
                        className="sr-only"
                        tabIndex={-1}
                        onChange={(event) => chooseAudioFile(event.currentTarget.files?.[0])}
                      />
                      {libraryAudios.length > 0 && <div className="question-audio-library-picker">
                        <span>Hoặc chọn audio đã có</span>
                        <DropdownSelect
                          ariaLabel="Chọn audio từ thư viện môn học"
                          className="dropdown-field"
                          value={selectedLibraryAudio?.url ?? ""}
                          placeholder="Audio đang gắn / tải tệp mới"
                          options={libraryAudios.map((asset) => ({ value: asset.url, label: `${asset.fileName} · ${asset.usageCount} câu hỏi` }))}
                          onChange={(value) => {
                            const selected = libraryAudios.find((asset) => asset.url === value) ?? null;
                            setSelectedLibraryAudio(selected);
                            setPendingAudio(null);
                            setAudioRemoved(false);
                            setAudioUploadError("");
                          }}
                        />
                      </div>}
                      <input
                        className="sr-only"
                        type="checkbox"
                        name="removeAudio"
                        checked={audioRemoved}
                        onChange={(event) => setAudioRemoved(event.currentTarget.checked)}
                      />
                      {audioUploading ? (
                        <div className="question-audio-uploading" role="status" aria-live="polite">
                          <LoaderCircle size={17} className="question-audio-spinner" />
                          <span className="question-audio-upload-name" title={pendingAudio?.file.name ?? "Audio"}>{pendingAudio?.file.name ?? "Audio"}</span>
                          <span className="question-audio-upload-status">Đang tải…</span>
                        </div>
                      ) : audioSource ? (
                        <QuestionAudioPlayer
                          key={audioSource}
                          src={audioSource}
                          fileName={audioFileName}
                          onReplace={() => audioInputRef.current?.click()}
                          onRemove={savedAudioUrl && !pendingAudio && !audioRequiredForFormat ? () => { setAudioRemoved(true); setSelectedLibraryAudio(null); } : undefined}
                        />
                      ) : (
                        <div
                          className={`question-audio-dropzone${audioDragActive ? " is-dragging" : ""}`}
                          onDragEnter={(event) => { event.preventDefault(); setAudioDragActive(true); }}
                          onDragOver={(event) => { event.preventDefault(); setAudioDragActive(true); }}
                          onDragLeave={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAudioDragActive(false);
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            setAudioDragActive(false);
                            chooseAudioFile(event.dataTransfer.files[0]);
                          }}
                        >
                          <div className="question-audio-drop-copy">
                            <span className="question-audio-upload-icon"><Upload size={16} /></span>
                            <span>{audioRemoved ? "Audio sẽ được gỡ khi lưu" : "Kéo thả tệp vào đây"}</span>
                          </div>
                          <div className="question-audio-drop-actions">
                            {audioRemoved && <button type="button" className="question-audio-text-button" onClick={() => setAudioRemoved(false)}>Hoàn tác</button>}
                            <button type="button" className="question-audio-choose-button" onClick={() => audioInputRef.current?.click()}>Chọn tệp</button>
                          </div>
                        </div>
                      )}
                      <p className="question-media-help">MP3, WAV, OGG, WebM hoặc MP4 · Tối đa 30 MB</p>
                      {audioUploadError && <p className="question-audio-error" role="alert">{audioUploadError}</p>}
                    </div>}
                  </section> : null;
                  })()}

                  <label>
                    Kỹ năng
                    <DropdownSelect
                      name="skill"
                      ariaLabel="Kỹ năng"
                      className="dropdown-field"
                      value={questionSkill}
                      onChange={(value) => setQuestionSkill(value as SkillTag)}
                      options={questionSkillOptions}
                    />
                  </label>
                  <label>
                    Nhóm dạng
                    <DropdownSelect ariaLabel="Nhóm dạng câu hỏi" className="dropdown-field" value={questionFormatGroupCode} onChange={selectQuestionGroup} options={[{ value: "", label: "Chọn nhóm dạng" }, ...availableGroupOptions]} />
                  </label>
                  <label>
                    Dạng chi tiết
                    <DropdownSelect name="questionFormatCode" ariaLabel="Dạng chi tiết câu hỏi" className="dropdown-field" value={questionFormatCode} onChange={selectQuestionFormat} disabled={!questionFormatGroupCode} options={[{ value: "", label: questionFormatGroupCode ? "Chọn dạng chi tiết" : "Chọn nhóm trước" }, ...formatsInSelectedGroup]} />
                  </label>
                  {(() => { const catalogFormat = formatGroups.flatMap((group) => group.formats).find((format) => format.code === questionFormatCode); const savedFormat: QuestionFormatSnapshot | null = modalQuestion !== "new" && modalQuestion.questionFormatSnapshot?.code === questionFormatCode ? modalQuestion.questionFormatSnapshot : null; return (savedFormat?.componentSchema ?? catalogFormat?.componentSchema)?.map((component) => (
                    <label key={component.id} className="form-full">
                      {component.label}{component.required ? " *" : ""}
                      {(["RADIO_GROUP", "CHECKBOX_GROUP", "DROPDOWN", "DRAG_DROP", "SORTABLE_LIST"].includes(component.type)) ? (
                        <textarea name={`componentData_${component.id}`} rows={3} defaultValue={modalQuestion !== "new" ? modalQuestion.componentData?.[component.id] ?? "" : ""} placeholder="Mỗi lựa chọn một dòng" />
                      ) : (
                        <input name={`componentData_${component.id}`} defaultValue={modalQuestion !== "new" ? modalQuestion.componentData?.[component.id] ?? "" : ""} placeholder={component.instructions || component.label} />
                      )}
                      <small>{component.instructions || "Cấu hình thành phần cho câu hỏi trong ngân hàng."}</small>
                    </label>
                  )); })()}
                  <label>
                    Phương thức trả lời
                    <DropdownSelect
                      name="responseMode"
                      ariaLabel="Phương thức trả lời"
                      className="dropdown-field"
                      value={selectedQuestionFormat?.responseMode ?? questionResponseMode}
                      onChange={(value) => setQuestionResponseMode(value as ResponseMode)}
                      disabled={Boolean(selectedQuestionFormat?.responseMode)}
                      options={responseOptions}
                    />
                  </label>
                  {modalQuestion !== "new" && (
                    <label>
                      Section
                      <input
                        disabled
                        value={
                          rows.find((r) => r.question.id === modalQuestion.id)
                            ?.sectionLabel ?? modalQuestion.section
                        }
                      />
                    </label>
                  )}
                  <label>
                    Unit
                    <DropdownSelect
                      name="unit"
                      ariaLabel="Unit"
                      className="dropdown-field"
                      defaultValue={
                        modalQuestion !== "new"
                          ? String(modalQuestion.unit ?? "")
                          : String(units[0]?.unitNo ?? "")
                      }
                      options={[
                        { value: "", label: "Không gắn Unit" },
                        ...units.map((u) => ({
                          value: String(u.unitNo),
                          label: `Unit ${u.unitNo} · ${u.unitName}`,
                        })),
                      ]}
                    />
                  </label>
                  <label>
                    Độ khó
                    <DropdownSelect
                      name="difficulty"
                      ariaLabel="Độ khó"
                      className="dropdown-field"
                      defaultValue={
                        modalQuestion !== "new"
                          ? (modalQuestion.difficulty ?? "AVERAGE")
                          : "AVERAGE"
                      }
                      options={difficultyOptions}
                    />
                  </label>
                  <label>
                    Điểm tối đa
                    <input
                      name="points"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      defaultValue={
                        modalQuestion !== "new" ? modalQuestion.points : 1
                      }
                    />
                  </label>
                  <label className="form-full">
                    Đáp án / hướng dẫn chấm
                    <textarea
                      name="answer"
                      rows={2}
                      defaultValue={
                        modalQuestion !== "new" ? modalQuestion.answer : ""
                      }
                    />
                  </label>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={closeQuestionModal}
                  >
                    Hủy
                  </button>
                  <button className="primary-button" disabled={saving}>
                    <Plus size={15} />
                    {saving
                      ? "Đang lưu..."
                      : modalQuestion === "new"
                        ? "Thêm câu hỏi"
                        : "Lưu thay đổi"}
                  </button>
                </div>
              </form>
            </div></Portal>
          )}
          {pendingDelete && (
            <ConfirmDeleteDialog
              title="Xóa câu hỏi?"
              subject={`Câu ${pendingDelete.number}`}
              detail={pendingDelete.prompt}
              description="Câu hỏi sẽ bị xóa khỏi bộ đề."
              warning="Nội dung câu hỏi và đáp án mẫu liên kết sẽ bị xóa."
              confirmLabel="Xóa câu hỏi"
              busy={deleting}
              onCancel={() => setPendingDelete(null)}
              onConfirm={() => void deleteQuestion(pendingDelete)}
            />
          )}
          {notice && (
            <div className="toast">
              <Info size={16} />
              {notice}
              <button onClick={() => setNotice("")} aria-label="Đóng thông báo">
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      )}
    </WorkspacePageFrame>
  );
}

export default function QuestionsPage() {
  return <IndependentQuestionBank />;
}
