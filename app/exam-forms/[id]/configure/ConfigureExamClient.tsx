"use client";
import Portal from "@/components/exam/Portal";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Eye, LayoutDashboard, PanelLeftClose, PanelLeftOpen, Save } from "lucide-react";
import type { Editor } from "@tiptap/core";
import RichTextEditor, { RichTextToolbar } from "@/features/exam-builder/RichTextEditor";
import builder from "@/features/exam-builder/ExamTemplateBuilder.module.css";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, BookOpen, Check, Clock3, FileQuestion,
  ListChecks, LoaderCircle, Plus, Search, Sparkles, Trash2, X,
} from "@/lib/icons";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import type { WorkspaceAccount } from "@/components/WorkspaceSidebar";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import styles from "./configure-exam.module.css";
import { ApiError, apiFetch } from "@/lib/api";
import { getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import ExamExportMenu from "@/components/exam/ExamExportMenu";
import ExamLifecycleBar from "@/components/exam/ExamLifecycleBar";
import ExamBankQuestionEditor from "@/components/exam/ExamBankQuestionEditor";
import IndependentQuestionBank from "@/components/question-bank/IndependentQuestionBank";
import { isExamLocked, lifecycleErrors, lockedMessage } from "@/lib/exam-lifecycle";
import type { BuilderAnswerKey, BuilderItem, BuilderPart, BuilderSection, BuilderStimulus, ExamBuilderList, ExamBuilderTemplate } from "@/lib/exam-builder";
import { weightToPoints } from "@/lib/exam-builder";
import type { AcademicSemester } from "@/lib/semesters";

type SourceQuestion = { item: BuilderItem; section: BuilderSection; partId: number; partNo: number; partTitle: string; formTitle: string };
type BankQuestion = { id: number; semesterId: number | null; semester: Pick<AcademicSemester, "id" | "code" | "name" | "academicYear"> | null; questionTypeCode?: string | null; questionTypeVersionId?: string | null; questionFormatCode: string; promptText: string | null; skillTag: BuilderItem["skillTag"]; status: "ACTIVE" | "INACTIVE"; workflowStatus?: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED"; data: { question?: Partial<BuilderItem> } };

function belongsToSemester(question: BankQuestion, semesterId: number | null | undefined) {
  return semesterId ? question.semesterId === semesterId || question.semesterId === null : question.semesterId === null;
}
const skillNames: Record<BuilderItem["skillTag"], string> = {
  VOCABULARY: "Từ vựng", GRAMMAR: "Ngữ pháp", READING: "Reading", LISTENING: "Listening",
  INTEGRATED: "Integrated", WRITING: "Writing", SPEAKING: "Speaking",
};
const typeNames: Record<BuilderItem["type"], string> = {
  BLANK: "Điền từ", QUESTION: "Câu hỏi", WRITING: "Bài viết",
  REPRODUCTION: "Tái hiện", ROLE_PLAY: "Đóng vai", FOLLOW_UP: "Phỏng vấn",
};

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

function sectionItems(template: ExamBuilderTemplate): SourceQuestion[] {
  return template.parts.flatMap((part) => part.sections.flatMap((section) =>
    section.items.filter((item) => !item.isFromExam).map((item) => ({ item, section, partId: part.id, partNo: part.partNo, partTitle: part.title, formTitle: `${template.courseCode} · ${template.formNo}` })),
  ));
}

function orderedSections(sections: BuilderSection[]) {
  return [...sections].sort((left, right) => left.orderNo - right.orderNo || left.code.localeCompare(right.code, "vi", { numeric: true }));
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

function sameStimulus(left: BuilderStimulus, right: BuilderStimulus) {
  return left.type === right.type && left.title === right.title && left.content === right.content &&
    left.wordCount === right.wordCount && left.readTimeSec === right.readTimeSec && left.audioUrl === right.audioUrl &&
    left.audioScript === right.audioScript && left.audioDurationSec === right.audioDurationSec &&
    left.playCount === right.playCount && left.voices === right.voices;
}

function stimulusPayload(stimulus: BuilderStimulus, orderNo: number) {
  return {
    orderNo, type: stimulus.type, title: stimulus.title, content: stimulus.content,
    wordCount: stimulus.wordCount, readTimeSec: stimulus.readTimeSec, audioUrl: stimulus.audioUrl,
    audioScript: stimulus.audioScript, audioDurationSec: stimulus.audioDurationSec,
    playCount: stimulus.playCount, voices: stimulus.voices,
  };
}

function answerKeyPayload(answerKey: BuilderAnswerKey) {
  return {
    fullMarkAnswer: answerKey.fullMarkAnswer,
    acceptedVariants: answerKey.acceptedVariants,
    partialAnswer: answerKey.partialAnswer,
    partialPoints: answerKey.partialPoints === null ? null : Number(answerKey.partialPoints),
    notes: answerKey.notes,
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
  const [notice, setNotice] = useState("");
  const [selectionProgress, setSelectionProgress] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<"exam" | "bank">("bank");
  const [pickerSectionId, setPickerSectionId] = useState<number | null>(null);
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [sourceForms, setSourceForms] = useState<ExamBuilderList["data"]>([]);
  const [sourceFormId, setSourceFormId] = useState("");
  const [sourceTemplate, setSourceTemplate] = useState<ExamBuilderTemplate | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [pickerQuery, setPickerQuery] = useState("");
  const [sourcePartId, setSourcePartId] = useState("");
  const [addingItemId, setAddingItemId] = useState<number | null>(null);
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
      return;
    }
    if (!quiet) setLoading(true);
    setError("");
    try {
      const currentAccount = await getSessionAccount();
      setAccount(currentAccount);
      const result = await apiFetch<ExamBuilderTemplate>(`/api/v1/exam-forms/${formId}`);
      setTemplate(result);
      setSelectedSectionId((current) => result.parts.flatMap((part) => part.sections).some((section) => section.id === current)
        ? current
        : result.parts[0]?.sections[0]?.id ?? null);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setError(errorMessage(cause));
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

  const selectedSection = template?.parts.flatMap((part) => part.sections).find((section) => section.id === selectedSectionId) ?? null;
  const pickerSection = template?.parts.flatMap((part) => part.sections).find((section) => section.id === pickerSectionId) ?? selectedSection;
  const previewSection = previewQuestion
    ? template?.parts.flatMap((part) => part.sections).find((section) => section.id === previewQuestion.sectionId)
    : undefined;
  const canEditPreviewQuestion = Boolean(template && previewQuestion && !examLocked && !paperPreview
    && previewQuestion.questionWorkflowStatus !== "APPROVED"
    && (previewQuestion.originType === "LEGACY"
      || (!previewQuestion.originType && !previewQuestion.isFromExam)
      || (previewQuestion.originType === "QUESTION_BANK" && previewQuestion.sourceQuestionBankId != null)));
  const editingPassage = editingBankQuestion?.hostStimulusId
    ? template?.parts.flatMap((part) => part.sections).find((section) => section.id === editingBankQuestion.sectionId)
      ?.stimuli.find((stimulus) => stimulus.id === editingBankQuestion.hostStimulusId && stimulus.type === "TEXT")
    : undefined;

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
  const questionCount = template?.parts.reduce((sum, part) => sum + part.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0), 0) ?? 0;
  const addedBankQuestionIds = useMemo(() => new Set((template?.parts.flatMap((part) => part.sections.flatMap((section) => section.items)) ?? []).map((item) => item.sourceId).filter((id): id is number => typeof id === "number")), [template]);
  const isBankQuestionAdded = (questionId: number) => addedBankQuestionIds.has(questionId);
  const isSectionAtLimit = (section: BuilderSection) => Boolean((section.templateSectionId || isPartQuestionSection(section)) && section.items.length >= Math.max(0, Number(section.questionCount) || 0));
  const pickerAtLimit = pickerSection ? isSectionAtLimit(pickerSection) : false;
  const sourceFormOptions: DropdownOption[] = sourceForms.map((form) => ({ value: String(form.id), label: `${form.courseCode} · ${form.formNo} — ${form.title}` }));
  const sourcePartOptions: DropdownOption[] = [{ value: "", label: "Tất cả phần thi" }, ...(sourceTemplate?.parts ?? []).map((part) => ({ value: String(part.id), label: `Phần ${String(part.partNo).padStart(2, "0")} · ${part.title}` }))];
  const bankQuestionTypeCode = (question: Pick<BankQuestion, "questionTypeCode" | "questionFormatCode">) => question.questionTypeCode || question.questionFormatCode;
  const examItemQuestionTypeCode = (item: Pick<BuilderItem, "questionTypeCode" | "questionFormatCode">) => item.questionTypeCode || item.questionFormatCode || "";
  const visibleBankQuestions = useMemo(() => bankQuestions.filter((question) => {
    const typeCode = bankQuestionTypeCode(question);
    const allowed = pickerSection?.allowedQuestionTypeCodes ?? [];
    return (!allowed.length || allowed.includes(typeCode)) &&
      `${question.promptText ?? ""} ${typeCode} ${skillNames[question.skillTag]}`.toLowerCase().includes(pickerQuery.trim().toLowerCase());
  }), [bankQuestions, pickerSection, pickerQuery]);
  const sourceQuestions = useMemo(() => sourceTemplate && pickerSection
    ? sectionItems(sourceTemplate).filter(({ item, section, partId }) => section.id !== pickerSection.id &&
      (!sourcePartId || String(partId) === sourcePartId) &&
      (!(pickerSection.allowedQuestionTypeCodes?.length) || Boolean(examItemQuestionTypeCode(item) && pickerSection.allowedQuestionTypeCodes.includes(examItemQuestionTypeCode(item)))) &&
      `${item.promptText ?? ""} ${item.itemNo} ${skillNames[item.skillTag]} ${typeNames[item.type]} ${section.code}`.toLowerCase().includes(pickerQuery.trim().toLowerCase()))
    : [], [sourceTemplate, pickerSection, sourcePartId, pickerQuery]);

  async function loadSourceForm(id: number) {
    setSourceLoading(true);
    setSourceError("");
    try {
      setSourceTemplate(await apiFetch<ExamBuilderTemplate>(`/api/v1/exam-forms/${id}`));
    } catch (cause) {
      setSourceTemplate(null);
      setSourceError(errorMessage(cause));
    } finally {
      setSourceLoading(false);
    }
  }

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

  async function openPicker(sectionId = selectedSectionId, targetOverride?: BuilderSection) {
    const target = targetOverride ?? template?.parts.flatMap((part) => part.sections).find((section) => section.id === sectionId);
    if (!target) return;
    setSelectedSectionId(target.id);
    setPickerSectionId(target.id);
    setPickerOpen(true);
    setPickerQuery("");
    setSourcePartId("");
    setSourceError("");
    if (sourceForms.length > 0) {
      if (!sourceTemplate && sourceFormId) await loadSourceForm(Number(sourceFormId));
      return;
    }
    setPickerLoading(true);
    try {
      const result = await apiFetch<ExamBuilderList>("/api/v1/exam-forms?page=1&limit=100");
      setSourceForms(result.data);
      const firstChoice = result.data.find((form) => form.id !== formId) ?? result.data[0];
      if (!firstChoice) {
        setSourceError("Kho đề chưa có bộ đề nào để chọn câu hỏi.");
        return;
      }
      setSourceFormId(String(firstChoice.id));
      await loadSourceForm(firstChoice.id);
    } catch (cause) {
      setSourceError(errorMessage(cause));
    } finally {
      setPickerLoading(false);
    }
  }

  async function openBankPicker(sectionId = selectedSectionId, targetOverride?: BuilderSection) {
    const target = targetOverride ?? template?.parts.flatMap((part) => part.sections).find((section) => section.id === sectionId);
    if (!target || !template) return;
    setSelectedSectionId(target.id);
    setPickerSectionId(target.id);
    setPickerMode("bank");
    setPickerOpen(true);
    setPickerQuery("");
    setSourceError("");
    setBankQuestions([]);
    setPickerLoading(true);
    try {
      const subjects = await apiFetch<Array<{ id: number; code: string }>>("/api/v1/subjects");
      const subject = subjects.find((entry) => entry.code.toUpperCase() === template.courseCode.toUpperCase());
      if (!subject) throw new Error("Không tìm thấy môn học của bộ đề để mở kho câu hỏi.");
      const allowed = target.allowedQuestionTypeCodes ?? [];
      const codes = allowed.length ? allowed : [""];
      const resultSets = await Promise.all(codes.map(async (questionTypeCode) => {
        const all: BankQuestion[] = [];
        let page = 1;
        let total = 0;
        do {
          const params = new URLSearchParams({ subjectId: String(subject.id), status: "ACTIVE", approvedOnly: "true", page: String(page), limit: "100" });
          if (template.semesterId) params.set("semesterId", String(template.semesterId));
          if (questionTypeCode) params.set("questionTypeCode", questionTypeCode);
          const result = await apiFetch<{ data: BankQuestion[]; total: number; page: number; limit: number }>(`/api/v1/question-bank?${params.toString()}`);
          all.push(...result.data); total = result.total; page += 1;
        } while (all.length < total);
        return all;
      }));
      setBankQuestions([...new Map(resultSets.flat().filter((question) => belongsToSemester(question, template.semesterId)).map((question) => [question.id, question])).values()]);
    } catch (cause) {
      setSourceError(errorMessage(cause));
    } finally {
      setPickerLoading(false);
    }
  }

  async function addBankQuestion(question: BankQuestion) {
    const target = template?.parts.flatMap((part) => part.sections).find((section) => section.id === pickerSectionId);
    if (!target) return;
    if (isBankQuestionAdded(question.id)) {
      setSourceError("Câu hỏi này đã có trong bộ đề.");
      return;
    }
    if (isSectionAtLimit(target)) {
      setSourceError("Section đã đủ số câu hỏi theo template.");
      return;
    }
    setBusy(true);
    setAddingItemId(question.id);
    setSourceError("");
    try {
      await apiFetch(`/api/v1/sections/${target.id}/items/from-question-bank/${question.id}`, { method: "POST" });
      await loadTemplate({ quiet: true });
    } catch (cause) {
      setSourceError(errorMessage(cause));
    } finally {
      setBusy(false);
      setAddingItemId(null);
    }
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
      .map((item) => item.sourceId).filter((id): id is number => typeof id === "number"));
    try {
      const subjects = await apiFetch<Array<{ id: number; code: string }>>("/api/v1/subjects");
      const subject = subjects.find((entry) => entry.code.toUpperCase() === template.courseCode.toUpperCase());
      if (!subject) throw new Error("Không tìm thấy môn học của bộ đề.");
      const typeResult = await apiFetch<{ data: Array<{ code: string; status?: string; implementationKey?: string | null }>; implementations: Array<{ key: string }> }>("/api/v1/question-type-definitions");
      const supportedImplementations = new Set((typeResult.implementations ?? []).map(({ key }) => key));
      const activeCodes = new Set((typeResult.data ?? [])
        .filter((type) => type.status === "ACTIVE" && Boolean(type.implementationKey && supportedImplementations.has(type.implementationKey)))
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

  async function copyQuestion(source: SourceQuestion) {
    const target = template?.parts.flatMap((part) => part.sections).find((section) => section.id === pickerSectionId);
    if (!template || !target) return;
    if (typeof source.item.sourceId === "number" && isBankQuestionAdded(source.item.sourceId)) {
      setSourceError("Câu hỏi này đã có trong bộ đề.");
      return;
    }
    if (isSectionAtLimit(target)) {
      setSourceError("Section đã đủ số câu hỏi theo template.");
      return;
    }
    setBusy(true);
    setAddingItemId(source.item.id);
    setSourceError("");
    setError("");
    let createdItemId: number | null = null;
    let wroteData = false;
    try {
      const stimulusMap = new Map<number, number>();
      const linkedStimuli = new Map<number, BuilderStimulus>(source.section.stimuli.map((stimulus) => [stimulus.id, stimulus]));
      for (const { stimulusId, stimulus } of source.item.stimuli) linkedStimuli.set(stimulusId, stimulus);
      const sourceStimulusIds = new Set<number>([
        ...(source.item.hostStimulusId ? [source.item.hostStimulusId] : []),
        ...source.item.stimuli.map(({ stimulusId }) => stimulusId),
      ]);
      const targetStimuli = [...target.stimuli];

      for (const sourceStimulusId of sourceStimulusIds) {
        const sourceStimulus = linkedStimuli.get(sourceStimulusId);
        if (!sourceStimulus) continue;
        const existingStimulus = targetStimuli.find((candidate) => sameStimulus(candidate, sourceStimulus));
        if (existingStimulus) {
          stimulusMap.set(sourceStimulusId, existingStimulus.id);
          continue;
        }
        const nextOrderNo = Math.max(0, ...targetStimuli.map((stimulus) => stimulus.orderNo)) + 1;
        const createdStimulus = await apiFetch<BuilderStimulus>(`/api/v1/sections/${target.id}/stimuli`, {
          method: "POST",
          body: JSON.stringify(stimulusPayload(sourceStimulus, nextOrderNo)),
        });
        wroteData = true;
        targetStimuli.push(createdStimulus);
        stimulusMap.set(sourceStimulusId, createdStimulus.id);
      }

      const nextItemNo = Math.max(0, ...target.items.map((item) => item.itemNo)) + 1;
      const created = await apiFetch<{ id: number }>(`/api/v1/sections/${target.id}/items`, {
        method: "POST",
        body: JSON.stringify({
          itemNo: nextItemNo,
          sourceId: source.item.sourceId ?? null,
          type: source.item.type,
          skillTag: source.item.skillTag,
          questionType: source.item.questionType,
          questionTypeCode: source.item.questionTypeCode ?? null,
          questionTypeVersionId: source.item.questionTypeVersionId ?? null,
          questionFormatCode: source.item.questionFormatCode,
          responseMode: source.item.responseMode,
          promptText: source.item.promptText,
          blankPrefix: source.item.blankPrefix,
          blankLength: source.item.blankLength,
          wordTarget: source.item.wordTarget,
          responseTimeSec: source.item.responseTimeSec,
          maxPoints: Number(source.item.maxPoints),
          difficulty: source.item.difficulty,
          target: source.item.target,
          hostStimulusId: source.item.hostStimulusId ? stimulusMap.get(source.item.hostStimulusId) ?? null : null,
          unitId: source.item.unit?.id ?? source.item.unitId,
          scoringRuleId: source.item.scoringRuleId,
          imageUrl: source.item.imageUrl,
          audioUrl: source.item.audioUrl,
          stimulusIds: source.item.stimuli.map(({ stimulusId }) => stimulusMap.get(stimulusId)).filter((id): id is number => id !== undefined),
        }),
      });
      createdItemId = created.id;
      wroteData = true;

      for (const answerKey of source.item.answerKeys) {
        await apiFetch(`/api/v1/items/${created.id}/answer-keys`, {
          method: "POST",
          body: JSON.stringify(answerKeyPayload(answerKey)),
        });
      }

      await loadTemplate({ quiet: true });
    } catch (cause) {
      setSourceError(createdItemId ? `Câu hỏi đã được tạo nhưng chưa sao chép đủ đáp án: ${errorMessage(cause)}` : errorMessage(cause));
      if (wroteData) await loadTemplate({ quiet: true });
    } finally {
      setBusy(false);
      setAddingItemId(null);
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
          {instructionsEditable && <span>Có thể chỉnh sửa</span>}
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

  return (
    <div className={`${builder.builderPage} ${styles.shell}`}>
      <main className={styles.mainArea}>
        <div className={styles.page}>
          {error && <div className="api-error" role="alert">{error}</div>}
          {notice && <div className={`management-notice${busy && selectionProgress ? " is-selecting" : ""}`} role="status" aria-live="polite">
            {busy && selectionProgress ? <span className="selection-progress-icon" aria-hidden="true"><Sparkles size={16} /></span> : <Sparkles size={15} />}
            <span className="management-notice-copy"><b>{busy ? "Đang chọn câu hỏi" : notice}</b>{busy && selectionProgress && <small>{selectionProgress}</small>}</span>
            {busy && selectionProgress ? <span className="selection-progress-track" aria-hidden="true"><i /></span> : !busy && <button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button>}
          </div>}

          {loading ? <div className="builder-loading"><LoaderCircle size={20} />Đang tải template đề thi...</div> : template ? <>
            {account ? <ExamLifecycleBar
              examFormId={template.id}
              status={template.status ?? "DRAFT"}
              approvedRevisionNo={template.approvedRevisionNo}
              role={account.role}
              toolbar
              actionsDisabled={hasPaperEdits || savingPaper}
              leadingContent={<Link className={styles.toolbarBack} href="/exam-forms" aria-label="Quay lại danh sách bộ đề" title="Quay lại danh sách bộ đề"><ArrowLeft size={17} /></Link>}
              onChanged={(next, message) => { setTemplate((current) => current ? { ...current, status: next.status, approvedRevisionNo: next.approvedRevisionNo } : current); setNotice(message); void loadTemplate({ quiet: true }); }}
              extraActions={<div className={styles.toolbarExtras}>
                {!examLocked && <span className={builder.saveStatus} role="status">{savingPaper ? "Đang lưu…" : hasPaperEdits ? "Chưa lưu" : "Đã lưu"}</span>}
                <button type="button" className={builder.secondaryButton} aria-pressed={paperPreview} onClick={() => setPaperPreview((current) => !current)}><Eye size={14} />{paperPreview ? "Quay lại soạn" : "Xem trước"}</button>
                {!examLocked && <button type="button" className={builder.primaryButton} disabled={!hasPaperEdits || savingPaper || paperPreview || busy} onClick={() => void savePaper()}><Save size={14} />Lưu</button>}
                <ExamExportMenu examFormId={template.id} formNo={template.formNo} role={account.role} approvedRevisionNo={template.approvedRevisionNo} />
                <button className="secondary-button auto-pick-button" onClick={() => void runAutomaticSelection(template.parts.flatMap((part) => part.sections.map((section) => section.id)))} disabled={busy || examLocked || paperPreview || savingPaper}><Sparkles size={15} />{busy ? "Đang chọn..." : "Tự động chọn"}</button>
              </div>}
            >
              <div className={styles.toolbarTitle}><h1>{template.title}</h1><p>{template.formNo} · {template.parts.length} phần thi · {questionCount} câu hỏi đã xếp</p></div>
            </ExamLifecycleBar> : <section className={`builder-heading ${styles.heading}`}>
              <Link className={styles.toolbarBack} href="/exam-forms" aria-label="Quay lại danh sách bộ đề" title="Quay lại danh sách bộ đề"><ArrowLeft size={17} /></Link>
              <div><h1>{template.title}</h1><p>{template.formNo} · {template.parts.length} phần thi · {questionCount} câu hỏi đã xếp</p></div>
              <div className="builder-actions"><button className="secondary-button auto-pick-button" onClick={() => void runAutomaticSelection(template.parts.flatMap((part) => part.sections.map((section) => section.id)))} disabled={busy || isExamLocked(template.status ?? "DRAFT")} title={isExamLocked(template.status ?? "DRAFT") ? lockedMessage(template.status ?? "DRAFT") : undefined}><Sparkles size={15} />{busy ? "Đang chọn..." : "Tự động chọn"}</button></div>
            </section>}

            <section className={`${builder.builderWorkspace} ${styles.paperWorkspace} ${leftCollapsed ? styles.paperOutlineCollapsed : ""}`}>
              {leftCollapsed ? <button className={`${builder.reopenPanel} ${styles.reopenOutline}`} type="button" aria-label="Mở cấu trúc đề thi" onClick={() => setLeftCollapsed(false)}><PanelLeftOpen size={15} /><span>Cấu trúc</span></button> : (
                <aside className={builder.outlinePanel} aria-label="Cấu trúc đề thi">
                  <header className={builder.panelHeader}>
                    <div><ListChecks size={16} /><b>Cấu trúc đề thi</b></div>
                    <button type="button" className={builder.iconButton} aria-label="Thu gọn cấu trúc" onClick={() => setLeftCollapsed(true)}><PanelLeftClose size={15} /></button>
                  </header>
                  <div className={builder.outlineScroll}>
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
                              <small>{Math.round(part.timeLimitSec / 60)} phút · {Number(part.rawPoints)} điểm · {part.weightPct}%</small>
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
                  </div>
                  <footer className={builder.outlineFooter}><span>{questionCount} câu đã xếp</span></footer>
                </aside>
              )}

              <section className={builder.documentPanel} aria-label="Tài liệu bộ đề">
                {!paperPreview && <div className={styles.paperToolbar}><RichTextToolbar editor={activeEditor?.isDestroyed ? null : activeEditor} disabled={!canEditPaper} /></div>}
                <div className={`${builder.documentScroll} ${styles.paperScroll} ${paperPreview ? styles.paperPreview : ""}`}>
                {template.parts.length ? <article className={`exam-document-page ${builder.assessmentPaper} ${styles.document}`}>
                  <header id="paper-title" className="exam-document-title">
                    <h2>{template.title}</h2>
                    <p>{template.courseCode} · {template.formNo}</p>
                    <dl className={styles.paperStats}>
                      <div><dt>Thời gian làm bài</dt><dd>{template.testingMinutes} <small>phút</small></dd></div>
                      <div><dt>Tổng điểm</dt><dd>{Number(template.totalPoints).toLocaleString("vi-VN")} <small>điểm</small></dd></div>
                      <div><dt>Số phần</dt><dd>{template.parts.length}</dd></div>
                      <div><dt>Số câu hỏi</dt><dd>{questionCount}</dd></div>
                    </dl>
                  </header>
                  {[...template.parts].sort((left, right) => left.partNo - right.partNo).map((part) => <section className={`exam-document-part ${styles.paperPart}`} key={part.id} id={`paper-part-${part.id}`}>
                    <span className={styles.paperPartNumber}><span>Part</span><b>{String(part.partNo).padStart(2, "0")}</b></span>
                    <header className="exam-document-part-heading">
                      <div className="w-full">
                        <h2>{part.title}</h2>
                        <dl className={`${styles.paperStats} ${styles.partStats}`}>
                          <div><dt>Thời lượng</dt><dd>{Math.round(part.timeLimitSec / 60)} <small>phút</small></dd></div>
                          <div><dt>Tổng điểm</dt><dd>{weightToPoints(part.weightPct).toLocaleString("vi-VN")} <small>điểm</small></dd></div>
                          <div><dt>Trọng số</dt><dd>{part.weightPct}%</dd></div>
                          <div><dt>Số câu</dt><dd>{part.questionCount ?? part.sections.reduce((sum, section) => sum + (section.questionCount ?? section.items.length), 0)}</dd></div>
                        </dl>
                      </div>
                    </header>
                    {renderInstructions(part)}
                    {orderedSections(part.sections).filter((section) => !isPartQuestionSection(section, part.partNo)).map((section) => {
                      const atLimit = isSectionAtLimit(section);
                      const limit = section.templateSectionId ? Math.max(0, Number(section.questionCount) || 0) : null;
                      const locked = busy || examLocked || paperPreview || savingPaper;
                      return <section className="exam-document-section" key={section.id} id={`paper-section-${section.id}`} data-config-section={section.id} onClick={() => selectPaper({ kind: "section", id: section.id })}>
                        <header className="exam-document-section-heading"><div><h3 className={styles.sectionTitle}>{sectionDocumentTitle(section)}</h3><small>{Math.round(section.timeLimitSec / 60)} phút · {Number(section.maxPoints).toLocaleString("vi-VN")} điểm</small></div><span>{section.items.length}{limit === null ? " câu" : ` / ${limit} câu`}</span></header>
                        {renderInstructions(part, section)}
                        <div className="exam-document-section-actions">
                          <span>{section.items.length ? `${section.items.length} câu đã thêm` : "Chưa có câu hỏi"}</span>
                          <div>
                            <button type="button" className="secondary-button auto-pick-button" onClick={(event) => { event.stopPropagation(); setSelectedSectionId(section.id); void runAutomaticSelection([section.id]); }} disabled={locked || atLimit} title={atLimit ? "Section đã đủ số câu theo template." : undefined}><Sparkles size={14} />Tự động</button>
                            <button type="button" className="secondary-button" onClick={(event) => { event.stopPropagation(); void openBankPicker(section.id); }} disabled={locked || atLimit} title={atLimit ? "Section đã đủ số câu theo template." : undefined}><BookOpen size={14} />Kho câu hỏi</button>
                            <button type="button" className="secondary-button" onClick={(event) => { event.stopPropagation(); setAuthoringSectionId(section.id); }} disabled={locked || atLimit || !template.template} title={!template.template ? "Cần liên kết template trước khi tạo câu mới." : atLimit ? "Section đã đủ số câu theo template." : undefined}><Plus size={14} />Tạo câu mới</button>
                          </div>
                        </div>
                        {section.items.length > 0 && <div className="exam-document-questions">{section.items.map((item, index) => <div className="exam-document-question-row" key={item.id}><article className="exam-document-question is-clickable" role="button" tabIndex={0} aria-label={`Xem chi tiết câu ${item.itemNo}`} onClick={(event) => { event.stopPropagation(); setPreviewQuestion(item); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPreviewQuestion(item); } }}><span>{index + 1}.</span><div><p>{item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><small>{typeNames[item.type]} · {skillNames[item.skillTag]}{item.unit ? ` · Unit ${item.unit.unitNo}` : ""} · {itemOriginLabel(item)}{questionEditedTag(item)}</small></div><b>{Number(item.maxPoints).toLocaleString("vi-VN")} điểm</b></article><button type="button" className="exam-document-question-delete" aria-label={`Xóa câu ${item.itemNo} khỏi đề`} title="Xóa câu khỏi đề" disabled={locked} onClick={(event) => { event.stopPropagation(); setPendingDeleteItem({ item, sectionCode: section.code }); }}><Trash2 size={14} /></button></div>)}</div>}
                      </section>;
                    })}
                    {!part.sections.some((section) => !isPartQuestionSection(section, part.partNo)) && (() => {
                      const target = part.sections.find((section) => isPartQuestionSection(section, part.partNo));
                      const atLimit = target ? isSectionAtLimit(target) : Math.max(0, Number(part.questionCount) || 0) === 0;
                      const locked = busy || examLocked || paperPreview || savingPaper;
                      return <>
                        <div className="exam-document-section-actions">
                          <span>{target?.items.length ? `${target.items.length} câu đã thêm` : "Chưa có câu hỏi"}{` · ${target?.items.length ?? 0} / ${Math.max(0, Number(part.questionCount) || 0)} câu`}</span>
                          <div>
                            <button type="button" className="secondary-button auto-pick-button" onClick={async (event) => { event.stopPropagation(); const section = target ?? await ensurePartQuestionSection(part.id); if (section) void runAutomaticSelection([section.id], [section]); }} disabled={locked || atLimit} title={atLimit ? `Part giới hạn ${Math.max(0, Number(part.questionCount) || 0)} câu theo template.` : undefined}><Sparkles size={14} />Tự động</button>
                            <button type="button" className="secondary-button" onClick={async (event) => { event.stopPropagation(); const section = target ?? await ensurePartQuestionSection(part.id); if (section) void openBankPicker(section.id, section); }} disabled={locked || atLimit} title={atLimit ? `Part giới hạn ${Math.max(0, Number(part.questionCount) || 0)} câu theo template.` : undefined}><BookOpen size={14} />Kho câu hỏi</button>
                            <button type="button" className="secondary-button" onClick={async (event) => { event.stopPropagation(); const section = target ?? await ensurePartQuestionSection(part.id); if (section) setAuthoringSectionId(section.id); }} disabled={locked || atLimit || !template.template} title={!template.template ? "Cần liên kết template trước khi tạo câu mới." : atLimit ? `Part giới hạn ${Math.max(0, Number(part.questionCount) || 0)} câu theo template.` : undefined}><Plus size={14} />Tạo câu mới</button>
                          </div>
                        </div>
                        {target?.items.length ? <div className="exam-document-questions">{target.items.map((item, index) => <div className="exam-document-question-row" key={item.id}><article className="exam-document-question is-clickable" role="button" tabIndex={0} aria-label={`Xem chi tiết câu ${item.itemNo}`} onClick={() => setPreviewQuestion(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPreviewQuestion(item); } }}><span>{index + 1}.</span><div><p>{item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><small>{typeNames[item.type]} · {skillNames[item.skillTag]}{item.unit ? ` · Unit ${item.unit.unitNo}` : ""} · {itemOriginLabel(item)}{questionEditedTag(item)}</small></div><b>{Number(item.maxPoints).toLocaleString("vi-VN")} điểm</b></article><button type="button" className="exam-document-question-delete" aria-label={`Xóa câu ${item.itemNo} khỏi đề`} title="Xóa câu khỏi đề" disabled={locked} onClick={() => setPendingDeleteItem({ item, sectionCode: `Part ${part.partNo}` })}><Trash2 size={14} /></button></div>)}</div> : null}
                      </>;
                    })()}
                  </section>)}
                </article> : <div className="builder-empty"><div><ListChecks size={21} /></div><b>Template chưa có Part</b><span>Đề thi hiện chưa có cấu trúc để xếp câu hỏi.</span></div>}
                </div>
              </section>
            </section>
          </> : <div className="builder-empty builder-page-empty"><div><FileQuestion size={21} /></div><b>Không tải được bộ đề</b><span>{error || "Kiểm tra lại bộ đề hoặc kết nối backend."}</span><button className="secondary-button" onClick={() => void loadTemplate()}>Thử lại</button></div>}
        </div>
      </main>

      {pickerOpen && <Portal><div className="modal-backdrop builder-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setPickerOpen(false); }}><section className="question-modal builder-picker">
        <div className="modal-header"><div><span className="modal-kicker">KHO CÂU HỎI</span><h2>{pickerSection && isPartQuestionSection(pickerSection) ? `Chọn câu cho Part ${template?.parts.find((part) => part.sections.some((section) => section.id === pickerSection.id))?.partNo ?? ""}` : `Chọn câu cho Section ${pickerSection?.code}`}</h2><p>Câu hỏi sẽ được sao chép vào đề; câu gốc trong kho vẫn giữ nguyên.</p></div><button className="icon-button" aria-label="Đóng" onClick={() => setPickerOpen(false)} disabled={busy}><X size={18} /></button></div>
        <div className="picker-controls"><label className="picker-search"><Search size={15} /><input value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Tìm theo nội dung, dạng câu hoặc kỹ năng..." /></label>{pickerMode === "exam" && <><DropdownSelect className="picker-form-select" ariaLabel="Chọn bộ đề nguồn" value={sourceFormId} options={sourceFormOptions} onChange={(value) => { const id = Number(value); setSourceFormId(value); setSourcePartId(""); setSourceTemplate(null); void loadSourceForm(id); }} disabled={pickerLoading || sourceFormOptions.length === 0} placeholder="Chọn bộ đề nguồn" /><DropdownSelect className="picker-part-select" ariaLabel="Lọc câu hỏi theo phần thi" value={sourcePartId} options={sourcePartOptions} onChange={setSourcePartId} disabled={sourceLoading || !sourceTemplate} /></>}</div>
        {sourceError && <div className="api-error" role="alert">{sourceError}</div>}
        {pickerLoading || (pickerMode === "exam" && sourceLoading) ? <div className="picker-loading"><LoaderCircle size={18} />Đang tải câu hỏi...</div> : <div className="picker-question-list">{pickerMode === "bank" ? visibleBankQuestions.map((question) => {
          const item = question.data.question ?? {};
          const itemType = item.type ?? "QUESTION";
          const alreadyAdded = isBankQuestionAdded(question.id);
          return <article className="picker-question-card" key={`bank-${question.id}`}>
            <div className={`question-icon ${itemType.toLowerCase()}`}><FileQuestion size={16} /></div>
            <div className="picker-question-copy">
              <div className="builder-question-meta"><span>Kho môn học</span><i />{question.questionFormatCode}<i />{question.semester ? `${question.semester.name} (${question.semester.code})` : "Chưa gắn kỳ"}</div>
              <p>{question.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p>
              <div className="builder-question-meta"><span>{typeNames[itemType]}</span><i />{skillNames[question.skillTag]}<i />{item.unitId ? `Unit #${item.unitId}` : "Chưa gắn Unit"}<i />{Number(item.maxPoints ?? 0).toLocaleString("vi-VN")} điểm{item.imageUrl ? " · Có ảnh" : ""}{item.audioUrl ? " · Có audio" : ""}</div>
            </div>
            <button className="picker-add-button" onClick={() => void addBankQuestion(question)} disabled={busy || alreadyAdded || pickerAtLimit} title={alreadyAdded ? "Câu hỏi này đã có trong bộ đề" : pickerAtLimit ? "Đã đủ số câu theo template" : "Thêm nhanh vào đề"}>
              <span>{addingItemId === question.id ? <LoaderCircle size={14} className="spin" /> : alreadyAdded ? <Check size={14} /> : <Plus size={14} />}</span>
              {addingItemId === question.id ? "Đang thêm" : alreadyAdded ? "Đã thêm" : "Thêm nhanh"}
            </button>
          </article>;
        }) : sourceQuestions.map((source) => {
          const alreadyAdded = typeof source.item.sourceId === "number" && isBankQuestionAdded(source.item.sourceId);
          return <article className="picker-question-card" key={`${source.formTitle}-${source.item.id}`}>
            <div className={`question-icon ${source.item.type.toLowerCase()}`}><FileQuestion size={16} /></div>
            <div className="picker-question-copy">
              <div className="builder-question-meta"><span>{source.formTitle}</span><i />Phần {source.partNo} · {source.partTitle}<i />Section {source.section.code}</div>
              <p>{source.item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p>
              <div className="builder-question-meta"><span>{typeNames[source.item.type]}</span><i />{skillNames[source.item.skillTag]}<i />{Number(source.item.maxPoints).toLocaleString("vi-VN")} điểm</div>
            </div>
            <button className="picker-add-button" onClick={() => void copyQuestion(source)} disabled={busy || alreadyAdded || pickerAtLimit} title={alreadyAdded ? "Câu hỏi này đã có trong bộ đề" : pickerAtLimit ? "Đã đủ số câu theo template" : "Thêm nhanh vào đề"}>
              <span>{addingItemId === source.item.id ? <LoaderCircle size={14} className="spin" /> : alreadyAdded ? <Check size={14} /> : <Plus size={14} />}</span>
              {addingItemId === source.item.id ? "Đang thêm" : alreadyAdded ? "Đã thêm" : "Thêm nhanh"}
            </button>
          </article>;
        })}
          {!sourceLoading && !pickerLoading && (pickerMode === "bank" ? visibleBankQuestions.length === 0 : sourceQuestions.length === 0) && <div className="picker-empty">{pickerMode === "bank" ? "Không tìm thấy câu hỏi phù hợp trong kho môn học hoặc Section đang giới hạn dạng khác." : sourceTemplate ? "Không tìm thấy câu hỏi phù hợp trong bộ đề nguồn này." : "Chọn một bộ đề để tải câu hỏi."}</div>}
        </div>}
        <div className="picker-footer"><span><Sparkles size={13} />{pickerMode === "bank" ? "Câu trong kho được sao chép kèm đáp án, media và dữ liệu chấm; câu gốc không bị thay đổi." : "Sao chép cả câu hỏi và đáp án mẫu; câu nguồn không bị thay đổi."}</span><button className="secondary-button" onClick={() => setPickerOpen(false)} disabled={busy}>Đóng</button></div>
      </section></div></Portal>}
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
        <ExamBankQuestionEditor item={editingBankQuestion} sharedPassage={editingPassage ?? undefined} passageUsedByOtherQuestions={passageUsedByOtherQuestions} onCancel={() => setEditingBankQuestion(null)} onSaved={() => {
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
          {previewQuestion.audioUrl && <section className="builder-question-detail-section"><h3>Audio</h3><audio className="builder-question-detail-audio" controls preload="metadata" src={previewQuestion.audioUrl}>Trình duyệt không hỗ trợ audio.</audio></section>}
          {previewStimuli.length > 0 && <section className="builder-question-detail-section">
            <h3>Tư liệu đi kèm</h3>
            {previewStimuli.map((stimulus) => <article className="builder-question-detail-stimulus" key={stimulus.id}>
              <b>{stimulus.title || stimulus.type}</b>
              {stimulus.content && <p>{stimulus.content}</p>}
              {stimulus.audioUrl && <audio controls preload="metadata" src={stimulus.audioUrl}>Trình duyệt không hỗ trợ audio.</audio>}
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
