"use client";
import Portal from "@/components/exam/Portal";
import ExamNoticeToast from "@/components/exam/ExamNoticeToast";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, Eye, LayoutDashboard, Save } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { ExamDocumentPanel, ExamOutlinePanel } from "@/features/exam-builder/ExamAuthoringPanels";
import RichTextEditor, { RichTextToolbar } from "@/features/exam-builder/RichTextEditor";
import builder from "@/features/exam-builder/ExamTemplateBuilder.module.css";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Check, FileQuestion,
  ListChecks, LoaderCircle, Trash2, X,
} from "@/lib/icons";
import type { WorkspaceAccount } from "@/components/WorkspaceSidebar";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import styles from "./configure-exam.module.css";
import { ApiError, apiFetch } from "@/lib/api";
import { getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import ExamExportMenu from "@/components/exam/ExamExportMenu";
import ExamLifecycleBar from "@/components/exam/ExamLifecycleBar";
import ExamBankQuestionEditor from "@/components/exam/ExamBankQuestionEditor";
import IndependentQuestionBank from "@/components/question-bank/IndependentQuestionBank";
import { isExamLocked, lifecycleErrors } from "@/lib/exam-lifecycle";
import { weightToPoints } from "@/lib/exam-builder";
import type { BuilderItem, BuilderPart, BuilderSection, BuilderStimulus, ExamBuilderTemplate } from "@/lib/exam-builder";
import type { AudioPlaybackPolicy } from "@/lib/templates";
import BankPickerSidebar, { BANK_DRAG_MIME, belongsToSemester, skillNames, typeNames, type BankQuestion } from "./BankPickerSidebar";
import ValidationInspector, { type ValidationGroup, type ValidationTarget, type ValidationStatus } from "@/features/exam-builder/ValidationInspector";

function errorMessage(error: unknown) {
  if (error instanceof ApiError && error.message.toUpperCase().includes("LOCKED")) return lifecycleErrors.EXAM_LOCKED;
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API.";
}

function itemOriginLabel(item: BuilderItem) {
  const origin = item.originType === "QUESTION_BANK" ? "Kho câu hỏi" : "Câu cũ";
  if (item.originType === "FORM" || item.isFromExam) return item.questionWorkflowStatus === "APPROVED" ? "Câu từ đề · Đã duyệt" : item.questionWorkflowStatus === "SUBMITTED" ? "Câu từ đề · Chờ duyệt" : "Câu từ đề · Nháp";
  if (!item.saveAsNewQuestion) return origin;
  return `${origin} · ${item.questionWorkflowStatus === "APPROVED" ? "Đã lưu vào kho" : "Lưu vào kho khi duyệt"}`;
}

function questionEditedTag(item: BuilderItem) {
  const tracksEdits = item.originType === "LEGACY" || item.originType === "QUESTION_BANK";
  return tracksEdits && item.questionWorkflowStatus && <span className={styles.questionEditedTag}>Đã chỉnh sửa</span>;
}

function questionValidationTargetId(sectionId: number, itemNo: number) {
  return `question-${sectionId}-${itemNo}`;
}

function validationPresentation(detail: string) {
  const text = detail.toLocaleLowerCase("vi");
  if (text.includes("rubric")) return { title: "Thiếu rubric chấm điểm", fix: "Gắn rubric hợp lệ cho câu hỏi hoặc chọn dạng câu hỏi không yêu cầu rubric." };
  if (text.includes("hình ảnh") || text.includes("hình ảnh bắt buộc")) return { title: "Thiếu hình ảnh bắt buộc", fix: "Thêm hình ảnh cho câu hỏi hoặc gắn tư liệu hình ảnh có tệp hợp lệ." };
  if (text.includes("âm thanh") || text.includes("tệp âm thanh")) return { title: "Thiếu tệp âm thanh bắt buộc", fix: "Thêm tệp âm thanh cho câu hỏi hoặc gắn tư liệu audio hợp lệ." };
  if (text.includes("tư liệu")) return { title: "Tư liệu tham chiếu chưa hợp lệ", fix: "Kiểm tra tư liệu của câu hỏi, bổ sung nội dung hoặc đường dẫn tệp có thể sử dụng." };
  if (text.includes("clo") || text.includes("chuẩn đầu ra")) return { title: "Chuẩn đầu ra chưa hợp lệ", fix: "Chọn CLO đang hoạt động và thuộc đúng môn học của đề thi." };
  if (text.includes("unit")) return { title: "Unit không thuộc môn học", fix: "Chọn lại Unit thuộc môn học đang gắn với đề thi." };
  if (text.includes("thời gian") || text.includes("giây")) return { title: "Thời lượng vượt giới hạn", fix: "Điều chỉnh thời lượng câu hỏi, Mục hoặc Phần để tổng thời gian nằm trong giới hạn." };
  if (text.includes("điểm") || text.includes("trọng số")) return { title: "Phân bổ điểm chưa khớp", fix: "Cân chỉnh điểm các Mục và Phần để tổng điểm, trọng số khớp cấu hình đề." };
  if (text.includes("câu hỏi") || text.includes("câu được chọn")) return { title: "Cấu hình câu hỏi chưa hoàn chỉnh", fix: "Kiểm tra số câu trong Mục, chế độ chọn câu và danh sách câu hỏi đã xếp." };
  if (text.includes("thứ tự") || text.includes("section")) return { title: "Cấu trúc đề thi chưa hợp lệ", fix: "Mở Phần hoặc Mục liên quan, sửa cấu hình rồi lưu thay đổi." };
  return { title: "Cần kiểm tra cấu hình đề thi", fix: "Mở vị trí liên quan, cập nhật dữ liệu và gửi lại bộ đề để kiểm tra." };
}

function parsePreflightIssues(message: string, exam: ExamBuilderTemplate | null): ValidationGroup[] {
  const grouped = new Map<string, ValidationGroup>();
  const add = (rule: string, detail: string, target: ValidationTarget | null, location: string) => {
    const cleanDetail = detail.trim().replace(/\s+/g, " ");
    const key = `${rule}::${cleanDetail.toLocaleLowerCase("vi")}`;
    const presentation = validationPresentation(cleanDetail);
    const current = grouped.get(key) ?? {
      id: `validation-${grouped.size}-${rule}`,
      severity: "error" as const,
      rule,
      title: presentation.title,
      description: cleanDetail,
      location,
      cause: cleanDetail,
      fix: presentation.fix,
      targets: [],
    };
    if (target && !current.targets.some((item) => item.id === target.id)) current.targets.push(target);
    if (location && current.location !== location && !current.location.includes(location)) {
      current.location = `${current.location}; ${location}`;
    }
    grouped.set(key, current);
  };

  for (const rawLine of message.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)) {
    const ruleMatch = rawLine.match(/^(BR-[A-Z]+-\d+)\s*·\s*(.*)$/i);
    const rule = ruleMatch?.[1]?.toUpperCase() ?? "VALIDATION";
    const text = ruleMatch?.[2] ?? rawLine;
    let matched = false;

    for (const part of exam?.parts ?? []) {
      for (const section of part.sections) {
        for (const item of section.items) {
          const marker = `${section.code} · Câu ${item.itemNo}`;
          const markerIndex = text.indexOf(marker);
          if (markerIndex < 0) continue;
          const detail = text.slice(markerIndex + marker.length).replace(/^\s*:\s*/, "").trim();
          add(rule, detail || text, {
            id: questionValidationTargetId(section.id, item.itemNo),
            label: `Câu ${item.itemNo}`,
            detail: `Part ${part.partNo} · Mục ${section.code}`,
          }, `Part ${part.partNo} · Mục ${section.code}`);
          matched = true;
          break;
        }
        if (matched) break;
      }
      if (matched) break;
    }
    if (matched) continue;

    for (const part of exam?.parts ?? []) {
      for (const section of part.sections) {
        const marker = `${section.code}:`;
        if (!text.startsWith(marker)) continue;
        const detail = text.slice(marker.length).trim();
        add(rule, detail || text, {
          id: `paper-section-${section.id}`,
          label: `Mục ${section.code}`,
          detail: `Part ${part.partNo} · ${section.title}`,
        }, `Part ${part.partNo} · Mục ${section.code}`);
        matched = true;
        break;
      }
      if (matched) break;
    }
    if (matched) continue;

    const partMatch = text.match(/^(?:Phần|Part)\s+(\d+)\s*:\s*(.*)$/i);
    if (partMatch) {
      const part = exam?.parts.find((item) => item.partNo === Number(partMatch[1]));
      add(rule, partMatch[2] || text, part ? { id: `paper-part-${part.id}`, label: `Phần ${part.partNo}`, detail: part.title } : null, part ? `Phần ${part.partNo}` : "Toàn bộ đề thi");
      continue;
    }
    add(rule, text, null, "Toàn bộ đề thi");
  }
  return [...grouped.values()];
}

function orderedSections(sections: BuilderSection[]) {
  return [...sections].sort((left, right) => left.orderNo - right.orderNo || left.code.localeCompare(right.code, "vi", { numeric: true }));
}

function questionAudioSources(item: BuilderItem, stimuli: ReadonlyMap<number, BuilderStimulus>) {
  const sources = new Map<string, string>();
  const host = item.hostStimulusId == null ? undefined : stimuli.get(item.hostStimulusId);
  for (const stimulus of [host, ...(item.stimuli ?? []).map(({ stimulus }) => stimulus)]) {
    const url = stimulus?.audioUrl?.trim();
    if (url) sources.set(url, stimulus?.title?.trim() ?? "");
  }
  const directUrl = item.audioUrl?.trim();
  if (directUrl && !sources.has(directUrl)) sources.set(directUrl, "");
  return sources;
}

function sharedSectionAudio(section: BuilderSection) {
  const stimuli = new Map(section.stimuli.map((stimulus) => [stimulus.id, stimulus]));
  const audio = new Map<string, { uses: number; title: string }>();
  for (const item of section.items) {
    for (const [url, title] of questionAudioSources(item, stimuli)) {
      const previous = audio.get(url);
      audio.set(url, { uses: (previous?.uses ?? 0) + 1, title: previous?.title || title });
    }
  }
  return new Map([...audio].filter(([, { uses }]) => uses > 1));
}

function AudioPlaybackSummary({ policy, section }: { policy: AudioPlaybackPolicy; section?: BuilderSection }) {
  const hasAudio = section?.stimuli.some(({ audioUrl }) => Boolean(audioUrl))
    || section?.items.some((item) => item.audioUrl || item.stimuli?.some(({ stimulus }) => stimulus.audioUrl));
  if (!hasAudio && policy.audioPlaybackMode !== "ON_START" && policy.audioPlayLimit == null) return null;
  return <p className={styles.executionRule}>
    <b>Audio:</b> {policy.audioPlaybackMode === "ON_START" ? "Tự phát khi bắt đầu phần" : "Sinh viên tự bấm phát"}
    {" · "}{policy.audioPlayLimit == null ? "Không giới hạn lượt nghe" : `${policy.audioPlayLimit} lượt nghe mỗi audio`}.
  </p>;
}

function isPartQuestionSection(section: BuilderSection, partNo?: number) {
  return Boolean(section.isPartQuestionSection || (
    section.title.trim().toLowerCase() === "questions" &&
    /^P\d+$/i.test(section.code.trim()) &&
    (partNo === undefined || section.code.trim().toUpperCase() === `P${partNo}`)
  ));
}

function sectionDocumentTitle(section: BuilderSection) {
  const code = section.code.trim();
  const title = section.title.trim().replace(/^section\s+/i, "");
  const escapedCode = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const suffix = title.replace(new RegExp(`^${escapedCode}(?:\\s*[-–—:·]\\s*|\\s+)?`, "i"), "").trim();
  return suffix ? `${code} – ${suffix}` : code;
}

function executionModeLabel(mode: BuilderPart["executionMode"] | BuilderSection["executionMode"], level: "section" | "question") {
  if (mode === "SEQUENTIAL") return level === "section" ? "Các Section làm tuần tự" : "Câu làm tuần tự";
  if (mode === "PARALLEL") return level === "section" ? "Các Section chạy song song, timer cùng chạy" : "Các câu chạy song song, timer cùng chạy";
  return level === "section" ? "Tự chọn Section tiếp theo" : "Tự chọn câu tiếp theo";
}

function timeLimitModeLabel(mode: BuilderPart["timeLimitMode"] | BuilderSection["timeLimitMode"]) {
  return mode === "ESTIMATED" ? "thời gian tham khảo" : "giới hạn thời gian bắt buộc";
}

function timeLimitLabel(seconds: number) {
  return seconds > 0 ? `${Math.round(seconds).toLocaleString("vi-VN")} giây` : "không giới hạn thời gian riêng";
}

function prepTimeLabel(seconds: number | null) {
  return seconds && seconds > 0 ? `chuẩn bị ${Math.round(seconds).toLocaleString("vi-VN")} giây` : "";
}

function sectionSelectionLabel(section: BuilderSection) {
  if (section.selectionMode === "CANDIDATE_CHOICE") return `thí sinh chọn ${section.selectionCount ?? 1} câu`;
  if (section.selectionMode === "RANDOM_N") return `chọn ngẫu nhiên ${section.selectionCount ?? 1} câu`;
  return "dùng các câu đã xếp";
}

function navigationLabel(allowBackNavigation: boolean | undefined) {
  return allowBackNavigation === false ? "không được quay lại" : "được phép quay lại";
}

type PaperSelection = { kind: "part" | "section"; id: number } | { kind: "exam" };
type PaperEdit =
  | { kind: "part"; id: number; field: "description"; value: string }
  | { kind: "section"; id: number; field: "instructions"; value: string };

function instructionHtml(value: string | null) {
  if (!value) return "<p></p>";
  if (/<\/?(?:p|br|h[1-6]|div|ul|ol|li|table|img|blockquote|strong|em|span|a)\b/i.test(value)) return value;
  return value.split(/\r?\n/).map((line) => {
    const text = line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return `<p>${text}</p>`;
  }).join("");
}

function editKey(edit: Pick<PaperEdit, "kind" | "id" | "field">) {
  return `${edit.kind}:${edit.id}:${edit.field}`;
}

function applyPaperEdit(exam: ExamBuilderTemplate, edit: PaperEdit): ExamBuilderTemplate {
  if (edit.kind === "part") {
    return { ...exam, parts: exam.parts.map((part) => part.id === edit.id ? { ...part, description: edit.value } : part) };
  }
  return {
    ...exam,
    parts: exam.parts.map((part) => ({
      ...part,
      sections: part.sections.map((section) => section.id === edit.id ? { ...section, instructions: edit.value } : section),
    })),
  };
}

export default function ConfigureExamPage({ formId }: { formId: number }) {
  const router = useRouter();
  const [account, setAccount] = useState<WorkspaceAccount | null>(() => getCachedSessionAccount());
  const [template, setTemplate] = useState<ExamBuilderTemplate | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [validationGroups, setValidationGroups] = useState<ValidationGroup[]>([]);
  const [validationStatus, setValidationStatus] = useState<ValidationStatus>("unchecked");
  const [validationCollapsed, setValidationCollapsed] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<"validation" | "bank">("validation");
  const [highlightedQuestionId, setHighlightedQuestionId] = useState("");
  const [notice, setNotice] = useState("");
  const [selectionProgress, setSelectionProgress] = useState("");
  const dismissNotice = useCallback(() => setNotice(""), []);
  const [bankSectionId, setBankSectionId] = useState<number | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<number | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [previewQuestion, setPreviewQuestion] = useState<BuilderItem | null>(null);
  const [editingBankQuestion, setEditingBankQuestion] = useState<BuilderItem | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<{ item: BuilderItem; sectionCode: string } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [authoringSectionId, setAuthoringSectionId] = useState<number | null>(null);
  const [paperSelection, setPaperSelection] = useState<PaperSelection>({ kind: "exam" });
  const [collapsedParts, setCollapsedParts] = useState<number[]>([]);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [paperPreview, setPaperPreview] = useState(false);
  const [activeEditor, setActiveEditor] = useState<Editor | null>(null);
  const [paperEdits, setPaperEdits] = useState<Record<string, PaperEdit>>({});
  const [savingPaper, setSavingPaper] = useState(false);
  const saveInProgress = useRef(false);
  const hasPaperEdits = Object.keys(paperEdits).length > 0;
  const examLocked = isExamLocked(template?.status ?? "DRAFT");
  const instructionsEditable = !examLocked && !paperPreview;
  const canEditPaper = instructionsEditable && !savingPaper;

  function changePaper(edit: PaperEdit, original: string) {
    const key = editKey(edit);
    setPaperEdits((current) => {
      const next = { ...current };
      if (edit.value === original) delete next[key];
      else next[key] = edit;
      return next;
    });
  }

  const savePaper = useCallback(async () => {
    if (examLocked || paperPreview || busy || saveInProgress.current) return;
    const edits = Object.values(paperEdits);
    if (edits.length === 0) return;
    saveInProgress.current = true;
    setSavingPaper(true);
    setError("");
    try {
      for (const edit of edits) {
        const resource = edit.kind === "part" ? "parts" : "sections";
        const value = edit.value.trim();
        const persisted = { ...edit, value };
        await apiFetch(`/api/v1/${resource}/${edit.id}`, {
          method: "PATCH",
          body: JSON.stringify({ [edit.field]: value }),
        });
        setTemplate((current) => {
          if (!current) return current;
          const updated = applyPaperEdit(current, persisted);
          return current.status === "APPROVED" || current.status === "REJECTED" ? { ...updated, status: "DRAFT" } : updated;
        });
        setPaperEdits((current) => {
          const next = { ...current };
          delete next[editKey(edit)];
          return next;
        });
      }
      setNotice("Đã lưu nội dung bộ đề.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      saveInProgress.current = false;
      setSavingPaper(false);
    }
  }, [busy, examLocked, paperEdits, paperPreview]);

  useEffect(() => {
    if (!hasPaperEdits) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const saveShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void savePaper();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", saveShortcut);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", saveShortcut);
    };
  }, [hasPaperEdits, savePaper]);

  const loadTemplate = useCallback(async ({ quiet = false }: { quiet?: boolean } = {}) => {
    if (!Number.isInteger(formId) || formId <= 0) {
      router.replace("/exam-forms");
      return false;
    }
    if (!quiet) setLoading(true);
    setError("");
    setValidationGroups([]);
    setValidationStatus((current) => quiet && current !== "unchecked" ? "stale" : "unchecked");
    try {
      const currentAccount = await getSessionAccount();
      setAccount(currentAccount);
      const result = await apiFetch<ExamBuilderTemplate>(`/api/v1/exam-forms/${formId}`);
      setTemplate(result);
      setSelectedSectionId((current) => result.parts.flatMap((part) => part.sections).some((section) => section.id === current)
        ? current
        : result.parts[0]?.sections[0]?.id ?? null);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace("/login");
        return false;
      }
      setError(errorMessage(cause));
      return false;
    } finally {
      setLoading(false);
    }
  }, [formId, router]);

  const canApproveExamQuestion = (item: BuilderItem) =>
    (account?.role === "ADMIN" || account?.role === "MANAGER")
    && (item.originType === "FORM" || item.isFromExam)
    && (item.questionWorkflowStatus === "SUBMITTED" || (item.isFromExam && item.questionWorkflowStatus === "DRAFT"))
    && item.createdById !== account.id && item.questionSubmittedById !== account.id
    && template?.status !== "INACTIVE";

  const approveExamQuestion = async (item: BuilderItem) => {
    if (!canApproveExamQuestion(item)) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/items/${item.id}/approve`, { method: "POST" });
      setNotice(`Câu ${item.itemNo} đã được duyệt và đưa vào kho câu hỏi.`);
      setPreviewQuestion(null);
      await loadTemplate({ quiet: true });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("oralbank:unauthorized", onUnauthorized);
    const timer = window.setTimeout(() => { void loadTemplate(); }, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("oralbank:unauthorized", onUnauthorized);
    };
  }, [loadTemplate, router]);

  useEffect(() => {
    if (!previewQuestion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewQuestion(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewQuestion]);

  useEffect(() => {
    if (!selectedSectionId) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(`[data-config-section="${selectedSectionId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedSectionId]);

  const bankSection = template?.parts.flatMap((part) => part.sections).find((section) => section.id === bankSectionId) ?? null;
  const previewSection = previewQuestion
    ? template?.parts.flatMap((part) => part.sections).find((section) => section.id === previewQuestion.sectionId)
    : undefined;
  const canEditPreviewQuestion = Boolean(template && previewQuestion && canEditPaper
    && previewQuestion.questionWorkflowStatus !== "APPROVED"
    && (previewQuestion.originType === "LEGACY"
      || (!previewQuestion.originType && !previewQuestion.isFromExam)
      || (previewQuestion.originType === "QUESTION_BANK" && previewQuestion.sourceQuestionBankId != null)));
  const editingHost = editingBankQuestion?.hostStimulusId
    ? template?.parts.flatMap((part) => part.sections).find((section) => section.id === editingBankQuestion.sectionId)
      ?.stimuli.find((stimulus) => stimulus.id === editingBankQuestion.hostStimulusId)
    : undefined;
  const editingPassage = editingHost?.type === "TEXT" ? editingHost : undefined;

  const passageUsedByOtherQuestions = Boolean(editingPassage && template?.parts.some((part) =>
    part.sections.some((section) => section.items.some((item) =>
      item.id !== editingBankQuestion?.id
      && (item.hostStimulusId === editingPassage.id || item.stimuli.some(({ stimulusId }) => stimulusId === editingPassage.id))
    ))
  ));

  const previewHostStimulus = previewSection?.stimuli.find((stimulus) => stimulus.id === previewQuestion?.hostStimulusId);
  const previewPassage = previewQuestion?.questionFormatCode === "PEN401_FA26_READ_ALOUD_COMPLETION"
    && previewHostStimulus?.type === "TEXT" && previewHostStimulus.content?.trim()
    ? previewHostStimulus
    : undefined;
  const previewStimuli = [
    ...(previewHostStimulus && !previewPassage ? [previewHostStimulus] : []),
    ...(previewQuestion?.stimuli ?? [])
      .filter(({ stimulusId }) => stimulusId !== previewHostStimulus?.id)
      .map(({ stimulus }) => stimulus),
  ];
  const previewSharedAudio = previewSection && !isPartQuestionSection(previewSection) ? sharedSectionAudio(previewSection) : undefined;
  const previewAudioIsShared = (url: string | null | undefined) => Boolean(url && previewSharedAudio?.has(url.trim()));
  const previewUsesSharedAudio = previewAudioIsShared(previewQuestion?.audioUrl)
    || previewStimuli.some(({ audioUrl }) => previewAudioIsShared(audioUrl));
  const visiblePreviewStimuli = previewStimuli.filter(({ audioUrl, content, imageUrl, audioScript }) => !previewAudioIsShared(audioUrl) || content || imageUrl || audioScript);
  const playingAudio = useRef<HTMLAudioElement | null>(null);
  const questionCount = template?.parts.reduce((sum, part) => sum + part.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0), 0) ?? 0;
  const addedBankQuestionIds = useMemo(() => new Set((template?.parts.flatMap((part) => part.sections.flatMap((section) => section.items)) ?? []).map((item) => item.sourceQuestionBankId).filter((id): id is number => typeof id === "number")), [template]);
  const isBankQuestionAdded = (questionId: number) => addedBankQuestionIds.has(questionId);
  const isSectionAtLimit = (section: BuilderSection) => Boolean((section.templateSectionId || isPartQuestionSection(section)) && section.items.length >= Math.max(0, Number(section.questionCount) || 0));
  const bankAtLimit = bankSection ? isSectionAtLimit(bankSection) : false;

  async function ensurePartQuestionSection(partId: number): Promise<BuilderSection | null> {
    const part = template?.parts.find((entry) => entry.id === partId);
    if (!part || part.sections.some((section) => !isPartQuestionSection(section, part.partNo))) return null;
    const existing = part.sections.find((section) => isPartQuestionSection(section, part.partNo));
    if (existing) return existing;
    try {
      const created = await apiFetch<BuilderSection>(`/api/v1/parts/${partId}/question-section`, { method: "POST" });
      const target: BuilderSection = { ...created, isPartQuestionSection: true, questionCount: Number(created.questionCount ?? part.questionCount ?? 0), allowedQuestionTypeCodes: created.allowedQuestionTypeCodes ?? part.allowedQuestionTypeCodes ?? [], stimuli: created.stimuli ?? [], items: created.items ?? [], prompts: created.prompts ?? [] };
      setTemplate((current) => current ? { ...current, parts: current.parts.map((entry) => entry.id === partId && !entry.sections.some((section) => section.id === target.id) ? { ...entry, sections: [...entry.sections, target] } : entry) } : current);
      return target;
    } catch (cause) {
      setError(errorMessage(cause));
      return null;
    }
  }

  function openBankPicker(sectionId = selectedSectionId, targetOverride?: BuilderSection) {
    const target = targetOverride ?? template?.parts.flatMap((part) => part.sections).find((section) => section.id === sectionId);
    if (!target || !template) return;
    setSelectedSectionId(target.id);
    setPaperSelection({ kind: "section", id: target.id });
    setBankSectionId(target.id);
    setRightPanelTab("bank");
    setValidationCollapsed(false);
    setSourceError("");
  }


  async function addBankQuestionById(questionId: number, sectionId: number) {
    const target = template?.parts.flatMap((part) => part.sections).find((section) => section.id === sectionId);
    if (!target) return;
    if (isBankQuestionAdded(questionId)) {
      setSourceError("Câu hỏi này đã có trong bộ đề.");
      return;
    }
    if (isSectionAtLimit(target)) {
      setSourceError("Section đã đủ số câu hỏi theo template.");
      return;
    }
    setBusy(true);
    setSourceError("");
    try {
      await apiFetch(`/api/v1/sections/${target.id}/items/from-question-bank/${questionId}`, { method: "POST" });
      await loadTemplate({ quiet: true });
    } catch (cause) {
      setSourceError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function addBankQuestion(question: BankQuestion) {
    if (bankSectionId === null) return;
    await addBankQuestionById(question.id, bankSectionId);
  }

  function bankDragOver(event: React.DragEvent, sectionId: number, allowed: boolean) {
    if (!allowed || sectionId !== bankSectionId || !event.dataTransfer.types.includes(BANK_DRAG_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragOverSectionId(sectionId);
  }

  function bankDragLeave(sectionId: number) {
    setDragOverSectionId((current) => current === sectionId ? null : current);
  }

  async function bankDrop(event: React.DragEvent, sectionId: number) {
    if (sectionId !== bankSectionId || !event.dataTransfer.types.includes(BANK_DRAG_MIME)) return;
    event.preventDefault();
    event.stopPropagation();
    setDragOverSectionId(null);
    const questionId = Number(event.dataTransfer.getData(BANK_DRAG_MIME));
    if (!Number.isInteger(questionId) || questionId <= 0) return;
    await addBankQuestionById(questionId, sectionId);
  }

  async function partBankDrop(event: React.DragEvent, partId: number) {
    if (!event.dataTransfer.types.includes(BANK_DRAG_MIME)) return;
    event.preventDefault();
    event.stopPropagation();
    setDragOverSectionId(null);
    const questionId = Number(event.dataTransfer.getData(BANK_DRAG_MIME));
    if (!Number.isInteger(questionId) || questionId <= 0) return;
    const part = template?.parts.find((entry) => entry.id === partId);
    const target = part?.sections.find((section) => isPartQuestionSection(section, part.partNo));
    if (target && target.id === bankSectionId) await addBankQuestionById(questionId, target.id);
  }

  async function deleteQuestionFromExam() {
    if (!pendingDeleteItem || deletingItem) return;
    const { item, sectionCode } = pendingDeleteItem;
    setDeletingItem(true);
    setError("");
    try {
      await apiFetch<void>(`/api/v1/items/${item.id}`, { method: "DELETE" });
      setPendingDeleteItem(null);
      setPreviewQuestion((current) => current?.id === item.id ? null : current);
      await loadTemplate({ quiet: true });
      setNotice(`Đã xóa câu ${item.itemNo} khỏi Section ${sectionCode}. Câu gốc trong kho câu hỏi vẫn được giữ.`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setDeletingItem(false);
    }
  }

  async function runAutomaticSelection(sectionIds: number[], sectionOverrides: BuilderSection[] = []) {
    if (!template || busy || !sectionIds.length) return;
    setBusy(true);
    setError("");
    setNotice("Đang chọn ngẫu nhiên câu hỏi từ kho môn học...");
    setSelectionProgress("Đang kết nối kho câu hỏi...");
    let addedCount = 0;
    let updatedSections = 0;
    const shortages: string[] = [];
    const reservedQuestionIds = new Set<number>((template.parts.flatMap((part) => part.sections.flatMap((section) => section.items)) ?? [])
      .map((item) => item.sourceQuestionBankId).filter((id): id is number => typeof id === "number"));
    try {
      const subjects = await apiFetch<Array<{ id: number; code: string }>>("/api/v1/subjects");
      const subject = subjects.find((entry) => entry.code.toUpperCase() === template.courseCode.toUpperCase());
      if (!subject) throw new Error("Không tìm thấy môn học của bộ đề.");
      const typeResult = await apiFetch<{ data: Array<{ code: string; status?: string }> }>("/api/v1/question-type-definitions");
      const activeCodes = new Set((typeResult.data ?? [])
        .filter((type) => type.status === "ACTIVE")
        .map((type) => type.code));
      const sections = sectionIds.map((id) => sectionOverrides.find((section) => section.id === id) ?? template.parts.flatMap((part) => part.sections).find((section) => section.id === id)).filter((section): section is BuilderSection => Boolean(section));
      const alreadyFilled = sections.filter((section) => section.items.length > 0).length;
      const sectionsToFill = sections.filter((section) => section.items.length < Math.max(0, Number(section.questionCount) || 0));

      for (const [sectionIndex, section] of sectionsToFill.entries()) {
        setSelectionProgress(`Đang tìm câu phù hợp · ${section.code} · ${sectionIndex + 1}/${sectionsToFill.length}`);
        const remaining = Math.max(0, Number(section.questionCount) - section.items.length);
        if (!remaining) continue;
        const allowed = section.allowedQuestionTypeCodes ?? [];
        const codes = (allowed.length ? allowed : [...activeCodes]).filter((code) => activeCodes.has(code));
        const resultSets = await Promise.all(codes.map(async (questionTypeCode) => {
          const questions: BankQuestion[] = [];
          let page = 1;
          let total = 0;
          do {
            const params = new URLSearchParams({ subjectId: String(subject.id), status: "ACTIVE", approvedOnly: "true", questionTypeCode, page: String(page), limit: "100" });
            if (template.semesterId) params.set("semesterId", String(template.semesterId));
            const result = await apiFetch<{ data: BankQuestion[]; total: number; page: number; limit: number }>("/api/v1/question-bank?" + params.toString());
            questions.push(...result.data);
            total = result.total;
            page += 1;
          } while (questions.length < total);
          return questions;
        }));
        const candidates = [...new Map(resultSets.flat().filter((question) => belongsToSemester(question, template.semesterId)).map((question) => [question.id, question])).values()]
          .filter((question) => question.status === "ACTIVE" && !reservedQuestionIds.has(question.id));
        for (let index = candidates.length - 1; index > 0; index -= 1) {
          const swapIndex = Math.floor(Math.random() * (index + 1));
          [candidates[index], candidates[swapIndex]] = [candidates[swapIndex]!, candidates[index]!];
        }
        setSelectionProgress(`Đang đưa câu hỏi vào ${section.code} · ${sectionIndex + 1}/${sectionsToFill.length}`);
        let addedToSection = 0;
        let rejectedCandidates = 0;
        let lastCandidateError = "";
        for (const question of candidates) {
          if (addedToSection >= remaining) break;
          try {
            await apiFetch("/api/v1/sections/" + section.id + "/items/from-question-bank/" + question.id, { method: "POST" });
            reservedQuestionIds.add(question.id);
            addedCount += 1;
            addedToSection += 1;
          } catch (cause) {
            if (!(cause instanceof ApiError) || cause.status >= 500 || cause.status === 401 || cause.status === 403 || cause.message.toUpperCase().includes("LOCKED")) throw cause;
            rejectedCandidates += 1;
            lastCandidateError = errorMessage(cause);
          }
        }
        if (addedToSection) updatedSections += 1;
        if (addedToSection < remaining) {
          const issue = section.code + ": còn thiếu " + (remaining - addedToSection) + " câu; có " + candidates.length + " câu trong kho";
          shortages.push(rejectedCandidates ? issue + ", " + rejectedCandidates + " câu không thể sao chép (" + lastCandidateError + ")" : issue);
        }
      }
      await loadTemplate({ quiet: true });
      const messages = ["Đã thêm " + addedCount + " câu ngẫu nhiên vào " + updatedSections + " section."];
      if (alreadyFilled) messages.push(alreadyFilled + " section đã có câu; hệ thống chỉ bổ sung số câu còn thiếu.");
      if (shortages.length) messages.push("Chưa đủ câu: " + shortages.join("; ") + ".");
      if (!addedCount && !shortages.length) messages[0] = "Các section đã đủ số câu theo template.";
      setNotice(messages.join(" "));
    } catch (cause) {
      await loadTemplate({ quiet: true });
      setError(errorMessage(cause));
      setNotice(addedCount ? "Đã thêm " + addedCount + " câu trước khi gặp lỗi." : "");
    } finally {
      setBusy(false);
      setSelectionProgress("");
    }
  }

  function selectPaper(selection: PaperSelection, scroll = false) {
    setPaperSelection(selection);
    if (selection.kind === "section") setSelectedSectionId(selection.id);
    if (scroll) {
      const id = selection.kind === "exam" ? "paper-title" : `paper-${selection.kind}-${selection.id}`;
      document.getElementById(id)?.scrollIntoView({ block: "nearest" });
    }
  }

  function paperValue(target: Omit<PaperEdit, "value">, original: string) {
    return paperEdits[editKey(target)]?.value ?? original;
  }

  function renderInstructions(part: BuilderPart, section?: BuilderSection) {
    const original = instructionHtml(section ? section.instructions : part.description);
    const edit: PaperEdit = section
      ? { kind: "section", id: section.id, field: "instructions", value: original }
      : { kind: "part", id: part.id, field: "description", value: original };
    if (paperPreview && paperValue(edit, original) === "<p></p>") return null;
    return (
      <div className={styles.inlineInstructions}>
        <div className={styles.instructionLabel}>
          <b>Instructions</b>
        </div>
        <RichTextEditor
          id={`instructions-${edit.kind}-${edit.id}`}
          editorLabel={section ? `Hướng dẫn Section ${section.code}` : `Hướng dẫn Part ${part.partNo}`}
          value={paperValue(edit, original)}
          onChange={(value) => changePaper({ ...edit, value }, original)}
          onEditorFocus={(editor) => { setActiveEditor(editor); setPaperSelection({ kind: section ? "section" : "part", id: edit.id }); }}
          placeholder="Nhập hướng dẫn…"
          editable={canEditPaper}
          sharedToolbar
          compact
        />
      </div>
    );
  }

  function renderSectionStimuli(section: BuilderSection, sharedAudio: ReturnType<typeof sharedSectionAudio>) {
    const visible = section.stimuli
      .filter((stimulus) => !stimulus.originType)
      .filter((stimulus) => stimulus.type !== "AUDIO" || !stimulus.audioUrl || !sharedAudio.has(stimulus.audioUrl.trim()))
      .filter((stimulus) => stimulus.content?.trim() || stimulus.imageUrl || stimulus.audioUrl || stimulus.audioScript?.trim() || stimulus.videoUrl)
      .sort((left, right) => left.orderNo - right.orderNo);
    const seen = new Set<string>();
    const unique = visible.filter((stimulus) => {
      const identity = stimulus.type === "AUDIO" && stimulus.audioUrl ? `AUDIO:${stimulus.audioUrl.trim()}` : JSON.stringify([
        stimulus.type,
        stimulus.title?.trim() ?? "",
        stimulus.content?.replace(/\s+/g, " ").trim() ?? "",
        stimulus.imageUrl ?? "",
        stimulus.audioUrl ?? "",
        stimulus.audioScript?.replace(/\s+/g, " ").trim() ?? "",
        stimulus.audioDurationSec ?? null,
        stimulus.playCount ?? null,
        stimulus.videoUrl ?? "",
      ]);
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
    if (!unique.length) return null;
    return <div className={styles.sectionStimulus}>{unique.map((stimulus) => (
      <article key={stimulus.id}>
        {stimulus.title?.trim() && <b className={styles.sectionStimulusTitle}>{stimulus.title}</b>}
        {stimulus.type === "IMAGE" && stimulus.imageUrl ? <img src={stimulus.imageUrl} alt={stimulus.title ?? "Tư liệu hình ảnh"} />
          : stimulus.type === "AUDIO" ? (stimulus.audioUrl ? <audio controls preload="none" src={stimulus.audioUrl} /> : stimulus.audioScript?.trim() ? <details><summary>Kịch bản audio</summary><p>{stimulus.audioScript}</p></details> : null)
          : stimulus.type === "VIDEO" && stimulus.videoUrl ? <video controls preload="none" src={stimulus.videoUrl} />
          : stimulus.content?.trim() ? stimulus.content.split(/\n{2,}/).filter((line) => line.trim()).map((line, index) => <p key={index}>{line}</p>)
          : null}
      </article>
    ))}</div>;
  }

  function renderQuestionRow(item: BuilderItem, index: number, section: BuilderSection, locked: boolean, sharedAudio?: ReturnType<typeof sharedSectionAudio>) {
    const targetId = questionValidationTargetId(section.id, item.itemNo);
    const itemHasIssues = validationGroups.some((group) => group.targets.some((target) => target.id === targetId));
    const itemAudioIsShared = Boolean(item.audioUrl && sharedAudio?.has(item.audioUrl.trim()));
    return <div className={`exam-document-question-row ${itemHasIssues ? styles.questionRowWithIssues : ""}`} key={item.id}>
      <article id={targetId} className={`exam-document-question is-clickable ${itemHasIssues ? styles.questionHasIssues : ""} ${highlightedQuestionId === targetId ? styles.questionHighlighted : ""}`} role="button" tabIndex={0} aria-label={`Xem chi tiết câu ${item.itemNo}`} onClick={(event) => { event.stopPropagation(); setPreviewQuestion(item); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPreviewQuestion(item); } }}>
          <span className={itemHasIssues ? styles.questionNumberWithIssue : undefined}>{itemHasIssues && <AlertTriangle size={12} aria-label="Có lỗi validation" />}{index + 1}.</span>
          <div><p>{item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p>{(item.imageUrl || (item.audioUrl && !itemAudioIsShared)) && <div className={styles.questionMedia} onClick={(event) => event.stopPropagation()}>{item.imageUrl && <img src={item.imageUrl} alt="Hình ảnh câu hỏi" />}{item.audioUrl && !itemAudioIsShared && <audio controls preload="none" src={item.audioUrl} />}</div>}<small>{typeNames[item.type]} · {skillNames[item.skillTag]}{item.unit ? ` · Unit ${item.unit.unitNo}` : ""} · {itemOriginLabel(item)}{questionEditedTag(item)}</small></div>
          <b>{Number(item.maxPoints).toLocaleString("vi-VN")} điểm</b>
      </article>
      <button type="button" className="exam-document-question-delete" aria-label={`Xóa câu ${item.itemNo} khỏi đề`} title="Xóa câu khỏi đề" disabled={locked} onClick={(event) => { event.stopPropagation(); setPendingDeleteItem({ item, sectionCode: section.code }); }}><Trash2 size={14} /></button>
    </div>;
  }

  function handlePreflightError(message: string) {
    setValidationGroups(parsePreflightIssues(message, template));
    setValidationStatus("invalid");
    setRightPanelTab("validation");
    setValidationCollapsed(false);
  }

  function selectValidationTarget(targetId: string) {
    setRightPanelTab("validation");
    setValidationCollapsed(false);
    if (targetId.startsWith("question-")) {
      const match = targetId.match(/^question-(\d+)-(\d+)$/);
      const sectionId = Number(match?.[1]);
      const part = template?.parts.find((candidate) => candidate.sections.some((section) => section.id === sectionId));
      if (part) {
        setCollapsedParts((current) => current.filter((id) => id !== part.id));
        setSelectedSectionId(sectionId);
        setPaperSelection({ kind: "section", id: sectionId });
      }
    } else if (targetId.startsWith("paper-section-")) {
      const sectionId = Number(targetId.slice("paper-section-".length));
      const part = template?.parts.find((candidate) => candidate.sections.some((section) => section.id === sectionId));
      if (part) {
        setCollapsedParts((current) => current.filter((id) => id !== part.id));
        setSelectedSectionId(sectionId);
        setPaperSelection({ kind: "section", id: sectionId });
      }
    } else if (targetId.startsWith("paper-part-")) {
      const partId = Number(targetId.slice("paper-part-".length));
      setCollapsedParts((current) => current.filter((id) => id !== partId));
      setPaperSelection({ kind: "part", id: partId });
    }
    window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      setHighlightedQuestionId(targetId);
      window.setTimeout(() => setHighlightedQuestionId((current) => current === targetId ? "" : current), 2200);
    });
  }

  return (
    <div className={`${builder.builderPage} ${styles.shell}`} onPlayCapture={(event) => {
      const target = event.target;
      if (!(target instanceof HTMLAudioElement)) return;
      if (playingAudio.current !== target) playingAudio.current?.pause();
      playingAudio.current = target;
    }}>
      <main className={styles.mainArea}>
        <div className={styles.page}>
          {error && <div className="api-error" role="alert">{error}</div>}
          <ExamNoticeToast message={notice} progress={selectionProgress} onDismiss={dismissNotice} />

          {loading ? <div className="builder-loading"><LoaderCircle size={20} />Đang tải bộ đề...</div> : template ? <>
            {account ? <ExamLifecycleBar
              examFormId={template.id}
              templateReviewHref={template.templateId ? `/templates/${template.templateId}` : undefined}
              status={template.status ?? "DRAFT"}
              approvedRevisionNo={template.approvedRevisionNo}
              role={account.role}
              toolbar
              actionsDisabled={hasPaperEdits || savingPaper}
              leadingContent={<Link className={styles.toolbarBack} href="/exam-forms" aria-label="Quay lại danh sách bộ đề" title="Quay lại danh sách bộ đề"><ArrowLeft size={17} /></Link>}
              onChanged={(next, message) => {
                setTemplate((current) => current ? { ...current, status: next.status, approvedRevisionNo: next.approvedRevisionNo } : current);
                setNotice(message);
                void loadTemplate({ quiet: true }).then((loaded) => {
                  setValidationGroups([]);
                  setValidationStatus(loaded && (next.status === "SUBMITTED" || next.status === "APPROVED") ? "valid" : "stale");
                });
              }}
              onPreflightError={handlePreflightError}
              extraActions={<div className={styles.toolbarExtras}>
                {!examLocked && <span className={builder.saveStatus} role="status">{savingPaper ? "Đang lưu…" : hasPaperEdits ? "Chưa lưu" : "Đã lưu"}</span>}
                <button type="button" className={builder.secondaryButton} aria-pressed={paperPreview} onClick={() => setPaperPreview((current) => !current)}><Eye size={14} />{paperPreview ? "Quay lại soạn" : "Xem trước"}</button>
                {!examLocked && <button type="button" className={builder.primaryButton} disabled={!hasPaperEdits || savingPaper || paperPreview || busy} onClick={() => void savePaper()}><Save size={14} />Lưu</button>}
                <ExamExportMenu examFormId={template.id} formNo={template.formNo} role={account.role} approvedRevisionNo={template.approvedRevisionNo} />
              </div>}
            >
              <div className={styles.toolbarTitle}><h1>{template.title}</h1><p>{template.formNo} · {template.parts.length} phần thi · {questionCount} câu hỏi đã xếp</p></div>
            </ExamLifecycleBar> : <section className={`builder-heading ${styles.heading}`}>
              <Link className={styles.toolbarBack} href="/exam-forms" aria-label="Quay lại danh sách bộ đề" title="Quay lại danh sách bộ đề"><ArrowLeft size={17} /></Link>
              <div><h1>{template.title}</h1><p>{template.formNo} · {template.parts.length} phần thi · {questionCount} câu hỏi đã xếp</p></div>
            </section>}

            <section className={`${builder.builderWorkspace} ${styles.paperWorkspace} ${leftCollapsed ? styles.paperOutlineCollapsed : ""} ${validationCollapsed ? styles.validationInspectorCollapsed : ""}`}>
              <ExamOutlinePanel
                collapsed={leftCollapsed}
                onCollapsedChange={setLeftCollapsed}
                reopenClassName={styles.reopenOutline}
                footer={<span>{questionCount} câu đã xếp</span>}
              >
                <div className={`${builder.outlineTemplate} ${paperSelection.kind === "exam" ? builder.outlineSelected : ""}`}>
                  <button type="button" className={builder.outlineTemplateSelect} onClick={() => selectPaper({ kind: "exam" }, true)}>
                    <LayoutDashboard size={15} /><span>{template.title}</span>
                  </button>
                </div>
                {[...template.parts].sort((left, right) => left.partNo - right.partNo).map((part) => {
                  const sections = orderedSections(part.sections).filter((section) => !isPartQuestionSection(section, part.partNo));
                  const expanded = !collapsedParts.includes(part.id);
                  return (
                    <div className={builder.outlinePart} key={part.id}>
                      <div className={`${builder.outlineRow} ${paperSelection.kind === "part" && paperSelection.id === part.id ? builder.outlineSelected : ""}`}>
                        {sections.length > 0 && <button type="button" className={builder.disclosure} aria-label={expanded ? `Thu gọn Part ${part.partNo}` : `Mở Part ${part.partNo}`} aria-expanded={expanded} onClick={() => setCollapsedParts((current) => expanded ? [...current, part.id] : current.filter((id) => id !== part.id))}><ChevronDown size={13} className={expanded ? undefined : "-rotate-90"} /></button>}
                        <span className={builder.outlinePartMark}>Part {part.partNo}</span>
                        <button type="button" className={builder.outlineName} onClick={() => selectPaper({ kind: "part", id: part.id }, true)}>
                          <span>{part.title}</span>
                          <small>{Math.round(part.timeLimitSec).toLocaleString("vi-VN")} giây · {Number(part.rawPoints)} điểm · {part.weightPct}%</small>
                        </button>
                        <span className={builder.outlineCount}>{part.sections.reduce((sum, section) => sum + section.items.length, 0)}</span>
                      </div>
                      {expanded && sections.length > 0 && <div className={builder.outlineNested}>
                        {sections.map((section) => <div className={builder.outlineSection} key={section.id}>
                          <div className={`${builder.outlineRow} ${paperSelection.kind === "section" && paperSelection.id === section.id ? builder.outlineSelected : ""}`}>
                            <span className={builder.sectionMark}><FileQuestion size={13} /></span>
                            <button type="button" className={builder.outlineName} onClick={() => selectPaper({ kind: "section", id: section.id }, true)}>
                              <span>{sectionDocumentTitle(section)}</span>
                              <small>{section.items.length} câu</small>
                            </button>
                          </div>
                        </div>)}
                      </div>}
                    </div>
                  );
                })}
              </ExamOutlinePanel>

              <ExamDocumentPanel label="Tài liệu bộ đề">
                {!paperPreview && <div className={styles.paperToolbar}><RichTextToolbar editor={activeEditor?.isDestroyed ? null : activeEditor} disabled={!canEditPaper} /></div>}
                <div className={`${builder.documentScroll} ${styles.paperScroll} ${paperPreview ? styles.paperPreview : ""}`}>
                {template.parts.length ? <article className={`exam-document-page ${builder.assessmentPaper} ${styles.document}`}>
                  <header id="paper-title" className="exam-document-title">
                    <h2>{template.title}</h2>
                    <p>{template.courseCode} · {template.formNo}</p>
                    <dl className={styles.paperStats}>
                      <div><dt>Thời gian làm bài</dt><dd>{(template.testingMinutes * 60).toLocaleString("vi-VN")} <small>giây</small></dd></div>
                      <div><dt>Tổng điểm</dt><dd>{Number(template.totalPoints).toLocaleString("vi-VN")} <small>điểm</small></dd></div>
                      <div><dt>Số phần</dt><dd>{template.parts.length}</dd></div>
                      <div><dt>Số câu hỏi</dt><dd>{questionCount}</dd></div>
                    </dl>
                    {template.template?.description?.trim() ? (
                      <div className={styles.paperDescription}>
                        {template.template.description.trim().split(/\r?\n/).map((line, index) => <p key={index}>{line}</p>)}
                      </div>
                    ) : null}
                  </header>
                  {[...template.parts].sort((left, right) => left.partNo - right.partNo).map((part) => {
                    const sections = orderedSections(part.sections).filter((section) => !isPartQuestionSection(section, part.partNo));
                    const hasSections = sections.length > 0;
                    const configuredQuestions = hasSections
                      ? sections.reduce((total, section) => total + (section.questionCount ?? section.items.length), 0)
                      : part.questionCount ?? part.sections.reduce((total, section) => total + (section.questionCount ?? section.items.length), 0);
                    const placedQuestions = sections.reduce((total, section) => total + section.items.length, 0);
                    const partQuestionTarget = part.sections.find((section) => isPartQuestionSection(section, part.partNo));
                    const partDropAllowed = Boolean(partQuestionTarget && partQuestionTarget.id === bankSectionId) && !hasSections && !(busy || examLocked || paperPreview || savingPaper) && !(partQuestionTarget ? isSectionAtLimit(partQuestionTarget) : Math.max(0, Number(part.questionCount) || 0) === 0);
                    return <section className={`exam-document-part ${styles.paperPart}${dragOverSectionId === part.id ? ` ${styles.dropHover}` : ""}`} key={part.id} id={`paper-part-${part.id}`} onClick={async (event) => { if (busy || examLocked || paperPreview || savingPaper || hasSections) return; if (event.target instanceof Element && event.target.closest("button, [contenteditable='true'], audio, video, .exam-document-question")) return; const target = partQuestionTarget ?? await ensurePartQuestionSection(part.id); if (target) openBankPicker(target.id, target); }} onDragOver={(event) => { if (partDropAllowed) bankDragOver(event, part.id, true); }} onDragLeave={() => bankDragLeave(part.id)} onDrop={(event) => { if (partDropAllowed) void partBankDrop(event, part.id); }}>
                    <span className={styles.paperPartNumber}><span>Part</span><b>{String(part.partNo).padStart(2, "0")}</b></span>
                    <header className="exam-document-part-heading">
                      <div className="w-full">
                        <h2>{part.title}</h2>
                        <dl className={`${styles.paperStats} ${styles.partStats}${hasSections ? ` ${styles.partStatsWithSections}` : ""}`}>
                          <div><dt>Thời lượng</dt><dd>{Math.round(part.timeLimitSec).toLocaleString("vi-VN")} <small>giây</small></dd></div>
                          <div><dt>Tổng điểm</dt><dd>{weightToPoints(part.weightPct).toLocaleString("vi-VN")} <small>điểm</small></dd></div>
                          <div><dt>Trọng số</dt><dd>{part.weightPct}%</dd></div>
                          {hasSections && <div><dt>Số Section</dt><dd>{sections.length}</dd></div>}
                          <div><dt>Số câu</dt><dd>{configuredQuestions}{hasSections && placedQuestions !== configuredQuestions && <small> · {placedQuestions} đã xếp</small>}</dd></div>
                        </dl>
                        <p className={styles.executionRule}><b>Thứ tự Part:</b> {executionModeLabel(part.executionMode, "section")} · {timeLimitModeLabel(part.timeLimitMode)} · {navigationLabel(part.allowBackNavigation)}{prepTimeLabel(part.prepTimeSec) ? ` · ${prepTimeLabel(part.prepTimeSec)}` : ""}.</p>
                      </div>
                    </header>
                    {!hasSections && <AudioPlaybackSummary policy={part} section={partQuestionTarget} />}
                    {renderInstructions(part)}
                    {sections.map((section) => {
                      const sharedAudio = sharedSectionAudio(section);
                      const atLimit = isSectionAtLimit(section);
                      const limit = section.templateSectionId ? Math.max(0, Number(section.questionCount) || 0) : null;
                      const locked = busy || examLocked || paperPreview || savingPaper;
                      return <section className={`exam-document-section ${styles.sectionAddTarget}${dragOverSectionId === section.id ? ` ${styles.dropHover}` : ""}`} key={section.id} id={`paper-section-${section.id}`} data-config-section={section.id} onClick={(event) => { if (locked || (event.target instanceof Element && event.target.closest("button, [contenteditable='true'], audio, video, .exam-document-question"))) return; openBankPicker(section.id); }} onDragOver={(event) => { bankDragOver(event, section.id, !locked && !atLimit); event.stopPropagation(); }} onDragLeave={() => bankDragLeave(section.id)} onDrop={(event) => void bankDrop(event, section.id)}>
                        <header className="exam-document-section-heading"><div><h3 className={styles.sectionTitle}>{sectionDocumentTitle(section)}</h3><div className={styles.sectionRuleLine}><small>{timeLimitLabel(section.timeLimitSec)} · {Number(section.maxPoints).toLocaleString("vi-VN")} điểm{prepTimeLabel(section.prepTimeSec) ? ` · ${prepTimeLabel(section.prepTimeSec)}` : ""}</small><small>{executionModeLabel(section.executionMode, "question")} · {timeLimitModeLabel(section.timeLimitMode)} · {navigationLabel(section.allowBackNavigation)} · {sectionSelectionLabel(section)}</small></div></div><span>{section.items.length}{limit === null ? " câu" : ` / ${limit} câu`}</span></header>
                        {renderInstructions(part, section)}
                        <AudioPlaybackSummary policy={section} section={section} />
                        {renderSectionStimuli(section, sharedAudio)}
                        {sharedAudio.size > 0 && <div className={styles.sectionStimulus}>
                          <b className={styles.sectionStimulusTitle}>Audio dùng chung</b>
                          {[...sharedAudio].map(([url, { title }]) => <audio key={url} aria-label={title || "Audio dùng chung của Section"} controls preload="none" src={url} />)}
                        </div>}
                        {section.items.length > 0 && <div className="exam-document-questions">{section.items.map((item, index) => renderQuestionRow(item, index, section, locked, sharedAudio))}</div>}
                      </section>;
                    })}
                    {!hasSections && (() => {
                      const target = partQuestionTarget;
                      const locked = busy || examLocked || paperPreview || savingPaper;
                      const sharedAudio = target ? sharedSectionAudio(target) : undefined;
                      return <>
                        {target ? renderSectionStimuli(target, sharedAudio ?? new Map()) : null}
                        {target?.items.length ? <div className="exam-document-questions">{target.items.map((item, index) => renderQuestionRow(item, index, target, locked, sharedAudio))}</div> : null}
                      </>;
                    })()}
                  </section>;
                  })}
                </article> : <div className="builder-empty"><div><ListChecks size={21} /></div><b>Template chưa có Part</b><span>Đề thi hiện chưa có cấu trúc để xếp câu hỏi.</span></div>}
                </div>
              </ExamDocumentPanel>
              <aside className={styles.rightSidebar} aria-label="Công cụ biên soạn đề">
                {bankSection && template && !validationCollapsed && <div className={styles.rightPanelTabs} role="tablist" aria-label="Công cụ bên cạnh tài liệu">
                  <button type="button" role="tab" aria-selected={rightPanelTab === "validation"} onClick={() => setRightPanelTab("validation")}>
                    Kiểm tra{validationGroups.length > 0 && <span>{validationGroups.length}</span>}
                  </button>
                  <button type="button" role="tab" aria-selected={rightPanelTab === "bank"} onClick={() => setRightPanelTab("bank")}>
                    Kho câu hỏi
                  </button>
                </div>}
                <div className={styles.rightPanelContent}>
                  {rightPanelTab === "bank" && bankSection && template && !validationCollapsed ? <BankPickerSidebar
                    key={bankSection.id}
                    courseCode={template.courseCode}
                    semesterId={template.semesterId}
                    section={bankSection}
                    sectionLabel={isPartQuestionSection(bankSection) ? `Part ${template.parts.find((part) => part.sections.some((section) => section.id === bankSection.id))?.partNo ?? ""}` : `Section ${bankSection.code}`}
                    addedSourceIds={addedBankQuestionIds}
                    atLimit={bankAtLimit}
                    busy={busy}
                    error={sourceError}
                    onAdd={addBankQuestion}
                    onAutoSelect={() => { void runAutomaticSelection([bankSection.id]); }}
                    onCreateNew={() => { setBankSectionId(null); setRightPanelTab("validation"); setAuthoringSectionId(bankSection.id); }}
                    onClose={() => { setBankSectionId(null); setRightPanelTab("validation"); }}
                  /> : <ValidationInspector
                    status={validationStatus}
                    groups={validationGroups}
                    collapsed={validationCollapsed}
                    onCollapsedChange={setValidationCollapsed}
                    onSelectTarget={selectValidationTarget}
                  />}
                </div>
              </aside>
            </section>
          </> : <div className="builder-empty builder-page-empty"><div><FileQuestion size={21} /></div><b>Không tải được bộ đề</b><span>{error || "Kiểm tra lại bộ đề hoặc kết nối backend."}</span><button className="secondary-button" onClick={() => void loadTemplate()}>Thử lại</button></div>}
        </div>
      </main>

      {pendingDeleteItem && <ConfirmDeleteDialog
        title="Xóa câu hỏi khỏi đề?"
        subject={`Câu ${pendingDeleteItem.item.itemNo} · Section ${pendingDeleteItem.sectionCode}`}
        detail={pendingDeleteItem.item.promptText || "Câu hỏi chưa có nội dung hiển thị."}
        description="Câu hỏi và đáp án liên kết sẽ bị gỡ khỏi bộ đề này."
        warning="Câu gốc trong kho câu hỏi không bị xóa. Thao tác này không thể hoàn tác trong bộ đề."
        confirmLabel="Xóa khỏi đề"
        busy={deletingItem}
        onCancel={() => setPendingDeleteItem(null)}
        onConfirm={() => void deleteQuestionFromExam()}
      />}
      {authoringSectionId !== null && template && <IndependentQuestionBank
        key={`exam-authoring-${authoringSectionId}`}
        examSectionId={authoringSectionId}
        examSemesterId={template.semesterId}
        standaloneAuthoringHref={`/exam-forms/${formId}/configure/questions/${authoringSectionId}/new`}
        onExamDialogClose={() => setAuthoringSectionId(null)}
        onExamQuestionCreated={() => {
          setAuthoringSectionId(null);
          setNotice("Đã tạo câu hỏi trong bộ đề. Câu hỏi sẽ chờ duyệt khi gửi bộ đề.");
          void loadTemplate({ quiet: true });
        }}
      />}
      {editingBankQuestion && <Portal><div className="modal-backdrop builder-preview-backdrop"><section className="question-modal builder-question-detail" role="dialog" aria-modal="true" aria-labelledby="bank-question-edit-title">
        <header className="modal-header"><div><h2 id="bank-question-edit-title">Sửa câu {editingBankQuestion.itemNo} trong đề</h2>{editingBankQuestion.sourceQuestionBankId != null && <p>Câu nguồn #{editingBankQuestion.sourceQuestionBankId}</p>}</div></header>
        <ExamBankQuestionEditor item={editingBankQuestion} courseCode={template?.courseCode ?? ""} hostStimulus={editingHost} passageUsedByOtherQuestions={passageUsedByOtherQuestions} onCancel={() => setEditingBankQuestion(null)} onSaved={() => {
          setEditingBankQuestion(null);
          setNotice("Đã lưu chỉnh sửa trong đề.");
          void loadTemplate({ quiet: true });
        }} />
      </section></div></Portal>}
      {previewQuestion && <Portal><div className="modal-backdrop builder-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewQuestion(null); }}><section className="question-modal builder-question-detail" role="dialog" aria-modal="true" aria-labelledby="builder-question-detail-title">
        <header className="modal-header"><div><span className="modal-kicker">CHI TIẾT CÂU HỎI · {itemOriginLabel(previewQuestion)}</span>{questionEditedTag(previewQuestion)}<h2 id="builder-question-detail-title">Câu {String(previewQuestion.itemNo).padStart(2, "0")}</h2><p>{previewQuestion.questionFormatCode ?? previewQuestion.questionType ?? typeNames[previewQuestion.type]}</p></div><button type="button" className="icon-button" aria-label="Đóng chi tiết câu hỏi" onClick={() => setPreviewQuestion(null)}><X size={18} /></button></header>
        <div className="builder-question-detail-scroll">
          <section className="builder-question-detail-section">
            <h3>Nội dung câu hỏi</h3>
            {previewPassage?.title && <p className="builder-question-detail-note"><b>{previewPassage.title}</b></p>}
            <p className="builder-question-detail-prompt">{previewPassage?.content ?? (previewQuestion.promptText || "Chưa có nội dung câu hỏi.")}</p>
            {previewPassage && previewQuestion.promptText?.trim() && previewQuestion.promptText.trim() !== previewPassage.content?.trim() && <div><small>Lời dẫn câu hỏi</small><p className="builder-question-detail-prompt">{previewQuestion.promptText}</p></div>}
            {previewQuestion.target && <p className="builder-question-detail-note"><b>Mục tiêu:</b> {previewQuestion.target}</p>}
            {(previewQuestion.blankPrefix || previewQuestion.blankLength !== null) && <p className="builder-question-detail-note"><b>Gợi ý điền từ:</b> {previewQuestion.blankPrefix || "—"}{previewQuestion.blankLength !== null ? ` · ${previewQuestion.blankLength} ký tự` : ""}</p>}
          </section>
          {previewQuestion.imageUrl && <section className="builder-question-detail-section"><h3>Hình ảnh</h3><img className="builder-question-detail-image" src={previewQuestion.imageUrl} alt="Hình ảnh câu hỏi" /></section>}
          {previewUsesSharedAudio && <p className="builder-question-detail-note">Câu này dùng audio chung ở đầu Section.</p>}
          {previewQuestion.audioUrl && !previewAudioIsShared(previewQuestion.audioUrl) && <section className="builder-question-detail-section"><h3>Audio</h3><audio className="builder-question-detail-audio" controls preload="metadata" src={previewQuestion.audioUrl}>Trình duyệt không hỗ trợ audio.</audio></section>}
          {visiblePreviewStimuli.length > 0 && <section className="builder-question-detail-section">
            <h3>Tư liệu đi kèm</h3>
            {visiblePreviewStimuli.map((stimulus) => <article className="builder-question-detail-stimulus" key={stimulus.id}>
              <b>{stimulus.title || stimulus.type}</b>
              {stimulus.content && <p>{stimulus.content}</p>}
              {stimulus.imageUrl && <img className="builder-question-detail-image" src={stimulus.imageUrl} alt={stimulus.title || "Hình ảnh đính kèm"} />}
              {stimulus.audioUrl && !previewAudioIsShared(stimulus.audioUrl) && <audio controls preload="metadata" src={stimulus.audioUrl}>Trình duyệt không hỗ trợ audio.</audio>}
              {stimulus.audioScript && <details><summary>Kịch bản audio</summary><p>{stimulus.audioScript}</p></details>}
            </article>)}
          </section>}
          <section className="builder-question-detail-section"><h3>Đáp án và hướng dẫn chấm</h3>{previewQuestion.answerKeys.length ? previewQuestion.answerKeys.map((answer, index) => <article className="builder-question-detail-answer" key={answer.id}><b>{index === 0 ? "Đáp án đầy đủ" : `Đáp án ${index + 1}`}</b><p>{answer.fullMarkAnswer}</p>{answer.acceptedVariants.length > 0 && <small>Chấp nhận thêm: {answer.acceptedVariants.join(" · ")}</small>}{answer.partialAnswer && <small>Đáp án một phần: {answer.partialAnswer}{answer.partialPoints !== null ? ` · ${Number(answer.partialPoints)} điểm` : ""}</small>}{answer.notes && <small>{answer.notes}</small>}</article>) : <p className="builder-question-detail-empty">Chưa có đáp án mẫu.</p>}</section>
        </div>
        <footer className="builder-question-detail-footer">
          <span>{previewQuestion.sourceQuestionBankId ? `Câu nguồn #${previewQuestion.sourceQuestionBankId}` : previewQuestion.questionWorkflowStatus === "APPROVED" ? "Câu đã được duyệt." : ""}</span>
          <div>
            {canEditPreviewQuestion && <button type="button" className="primary-button" disabled={busy} onClick={() => { setEditingBankQuestion(previewQuestion); setPreviewQuestion(null); }}>Sửa trong đề này</button>}
            {canApproveExamQuestion(previewQuestion) && <button type="button" className="primary-button" disabled={busy} onClick={() => void approveExamQuestion(previewQuestion)}>{busy ? <><LoaderCircle size={14} />Đang duyệt</> : <><Check size={14} />Duyệt câu vào kho</>}</button>}
            <button type="button" className="secondary-button" onClick={() => setPreviewQuestion(null)}>Đóng</button>
          </div>
        </footer>
      </section></div></Portal>}
    </div>
  );
}
