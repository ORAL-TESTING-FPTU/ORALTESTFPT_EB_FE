"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, FileQuestion, LoaderCircle, Plus, Search, Sparkles, X } from "@/lib/icons";
import QuestionCandidatePreview from "@/components/question-bank/QuestionCandidatePreview";
import { apiFetch } from "@/lib/api";
import type { BuilderItem, BuilderSection, BuilderStimulus } from "@/lib/exam-builder";
import type { AcademicSemester } from "@/lib/semesters";
import styles from "./configure-exam.module.css";

export type BankQuestion = {
  id: number;
  semesterId: number | null;
  semester: Pick<AcademicSemester, "id" | "code" | "name" | "academicYear"> | null;
  questionTypeCode?: string | null;
  questionTypeVersionId?: string | null;
  questionFormatCode: string;
  promptText: string | null;
  skillTag: BuilderItem["skillTag"];
  status: "ACTIVE" | "INACTIVE";
  workflowStatus?: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
  data: {
    question?: Partial<BuilderItem>;
    hostStimulus?: BuilderStimulus | null;
    stimuli?: BuilderStimulus[];
    answerKeys?: Array<{ fullMarkAnswer: string; acceptedVariants?: string[] }>;
  };
};

export function belongsToSemester(question: BankQuestion, semesterId: number | null | undefined) {
  return semesterId ? question.semesterId === semesterId || question.semesterId === null : question.semesterId === null;
}

export const BANK_DRAG_MIME = "application/x-oral-bank-question";

export const skillNames: Record<BuilderItem["skillTag"], string> = {
  VOCABULARY: "Từ vựng", GRAMMAR: "Ngữ pháp", READING: "Reading", LISTENING: "Listening",
  INTEGRATED: "Integrated", WRITING: "Writing", SPEAKING: "Speaking",
};
export const typeNames: Record<BuilderItem["type"], string> = {
  BLANK: "Điền từ", QUESTION: "Câu hỏi", WRITING: "Bài viết",
  REPRODUCTION: "Tái hiện", ROLE_PLAY: "Đóng vai", FOLLOW_UP: "Phỏng vấn",
};
const audioItemTypes = new Set<BuilderItem["type"]>(["REPRODUCTION", "ROLE_PLAY", "FOLLOW_UP"]);

export async function loadBankQuestions(courseCode: string, semesterId: number | null | undefined, allowedCodes: string[]): Promise<BankQuestion[]> {
  const subjects = await apiFetch<Array<{ id: number; code: string }>>("/api/v1/subjects");
  const subject = subjects.find((entry) => entry.code.toUpperCase() === courseCode.toUpperCase());
  if (!subject) throw new Error("Không tìm thấy môn học của bộ đề để mở kho câu hỏi.");
  const filters = allowedCodes.length
    ? allowedCodes.flatMap((code) => [{ key: "questionTypeCode", value: code }, { key: "formatCode", value: code }])
    : [{ key: "", value: "" }];
  const resultSets = await Promise.all(filters.map(async ({ key, value }) => {
    const all: BankQuestion[] = [];
    let page = 1;
    let total = 0;
    do {
      const params = new URLSearchParams({ subjectId: String(subject.id), status: "ACTIVE", approvedOnly: "true", page: String(page), limit: "100" });
      if (semesterId) params.set("semesterId", String(semesterId));
      if (key && value) params.set(key, value);
      const result = await apiFetch<{ data: BankQuestion[]; total: number; page: number; limit: number }>(`/api/v1/question-bank?${params.toString()}`);
      all.push(...result.data); total = result.total; page += 1;
    } while (all.length < total);
    return all;
  }));
  return [...new Map(resultSets.flat().filter((question) => belongsToSemester(question, semesterId)).map((question) => [question.id, question])).values()];
}

type Props = {
  courseCode: string;
  semesterId: number | null | undefined;
  section: BuilderSection;
  sectionLabel: string;
  addedSourceIds: ReadonlySet<number>;
  atLimit: boolean;
  busy: boolean;
  error: string;
  onAdd: (question: BankQuestion) => Promise<void>;
  onAutoSelect: () => void;
  onCreateNew: () => void;
  onClose: () => void;
};

export default function BankPickerSidebar({ courseCode, semesterId, section, sectionLabel, addedSourceIds, atLimit, busy, error, onAdd, onAutoSelect, onCreateNew, onClose }: Props) {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const allowedKey = (section.allowedQuestionTypeCodes ?? []).join(",");
  const allowedCodes = useMemo(() => allowedKey ? allowedKey.split(",") : [], [allowedKey]);
  const requestKey = `${courseCode}|${semesterId ?? ""}|${section.id}|${allowedKey}`;
  const [loadedKey, setLoadedKey] = useState(requestKey);
  if (loadedKey !== requestKey) {
    setLoadedKey(requestKey);
    setQuestions([]);
    setLoading(true);
    setLoadError("");
    setExpandedId(null);
    setQuery("");
  }

  useEffect(() => {
    let active = true;
    loadBankQuestions(courseCode, semesterId, allowedCodes)
      .then((rows) => { if (active) { setQuestions(rows); setLoading(false); } })
      .catch((cause: unknown) => { if (active) { setLoadError(cause instanceof Error ? cause.message : "Không kết nối được với API."); setLoading(false); } });
    return () => { active = false; };
  }, [courseCode, semesterId, section.id, allowedCodes]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const sectionQuestions = useMemo(() => {
    const allowed = section.allowedQuestionTypeCodes ?? [];
    return questions.filter((question) => !allowed.length || allowed.includes(question.questionTypeCode ?? "") || allowed.includes(question.questionFormatCode));
  }, [questions, section.allowedQuestionTypeCodes]);
  const visible = useMemo(() => sectionQuestions.filter((question) => {
    const typeCode = question.questionTypeCode ?? question.questionFormatCode;
    return `${question.promptText ?? ""} ${typeCode} ${skillNames[question.skillTag]}`.toLowerCase().includes(query.trim().toLowerCase());
  }), [sectionQuestions, query]);
  const sectionSourceIds = useMemo(() => new Set(section.items.map((item) => item.sourceQuestionBankId).filter((id): id is number => typeof id === "number")), [section.items]);
  const usedElsewhereCount = sectionQuestions.filter((question) => addedSourceIds.has(question.id) && !sectionSourceIds.has(question.id)).length;
  const availableCount = sectionQuestions.filter((question) => !addedSourceIds.has(question.id)).length;

  async function handleAdd(question: BankQuestion) {
    setAddingId(question.id);
    try { await onAdd(question); } finally { setAddingId(null); }
  }

  return (
    <aside className={styles.bankSidebar} aria-label={`Kho câu hỏi cho ${sectionLabel}`}>
      <header className={styles.bankSidebarHeader}>
        <div>
          <span className={styles.bankKicker}>KHO CÂU HỎI</span>
          <h2>{sectionLabel}</h2>
          <p>Kéo thả câu hỏi vào section trên đề, hoặc bấm Thêm. Câu gốc trong kho vẫn giữ nguyên.</p>
          <div className={styles.bankSectionActions}>
            <button type="button" className="secondary-button auto-pick-button" onClick={onAutoSelect} disabled={busy || atLimit}><Sparkles size={13} />Tự động</button>
            <button type="button" className="secondary-button" onClick={onCreateNew} disabled={busy || atLimit}><Plus size={13} />Tạo câu mới</button>
          </div>
        </div>
        <button type="button" className="icon-button" aria-label="Đóng kho câu hỏi" onClick={onClose} disabled={busy}><X size={18} /></button>
      </header>
      <label className={styles.bankSearch}>
        <Search size={15} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo nội dung, dạng câu hoặc kỹ năng..." />
      </label>
      {(error || loadError) && <div className="api-error" role="alert">{error || loadError}</div>}
      {loading ? <div className={styles.bankLoading}><LoaderCircle size={18} className="spin" />Đang tải câu hỏi...</div> : (
        <div className={styles.bankList}>
          {visible.map((question) => {
            const item = question.data.question ?? {};
            const itemType = item.type ?? "QUESTION";
            const added = addedSourceIds.has(question.id);
            const expanded = expandedId === question.id;
            const stimuli = question.data.stimuli ?? [];
            const attachedText = stimuli.find((stimulus) => stimulus.type === "TEXT" && stimulus.title === "Đoạn văn đính kèm")?.content ?? undefined;
            const audioUrl = item.audioUrl || question.data.hostStimulus?.audioUrl || stimuli.find((stimulus) => stimulus.audioUrl)?.audioUrl || undefined;
            const imageUrl = item.imageUrl || stimuli.find((stimulus) => stimulus.imageUrl)?.imageUrl || undefined;
            const videoUrl = stimuli.find((stimulus) => stimulus.videoUrl)?.videoUrl || undefined;
            return (
              <article
                key={question.id}
                className={`${styles.bankCard} ${added ? styles.bankCardAdded : ""} ${draggingId === question.id ? styles.bankCardDragging : ""}`}
                draggable={!added && !atLimit && !busy}
                onDragStart={(event) => { event.dataTransfer.setData(BANK_DRAG_MIME, String(question.id)); event.dataTransfer.effectAllowed = "copy"; setDraggingId(question.id); }}
                onDragEnd={() => setDraggingId(null)}
              >
                <div className={styles.bankCardHeader}>
                  <span className={`question-icon ${itemType.toLowerCase()}`}><FileQuestion size={16} /></span>
                  <div className={styles.bankCardIdentity}>
                    <b>{question.questionFormatCode}</b>
                    <span>{question.semester ? `${question.semester.name} (${question.semester.code})` : "Chưa gắn kỳ"}</span>
                  </div>
                  <button type="button" className={styles.bankExpand} aria-label={expanded ? "Thu gọn câu hỏi" : "Xem chi tiết câu hỏi"} aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : question.id)}>
                    <ChevronDown size={14} className={expanded ? styles.bankChevronOpen : styles.bankChevron} />
                  </button>
                </div>
                <button type="button" className={styles.bankCardQuestion} aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : question.id)}>
                  <span>{question.promptText || "Câu hỏi chưa có nội dung hiển thị."}</span>
                </button>
                <div className={styles.bankCardFooter}>
                  <span className={styles.bankCardFacts}>
                    <span>{typeNames[itemType]}</span><i />
                    <span>{skillNames[question.skillTag]}</span><i />
                    <span>{item.unitId ? `Unit #${item.unitId}` : "Chưa gắn Unit"}</span>
                    <b>{Number(item.maxPoints ?? 0).toLocaleString("vi-VN")} điểm</b>
                    {(item.imageUrl || audioUrl) && <em>{item.imageUrl ? "Ảnh" : "Audio"}{item.imageUrl && audioUrl ? " · Audio" : ""}</em>}
                  </span>
                  <button
                    type="button"
                    className={styles.bankAdd}
                    onClick={() => void handleAdd(question)}
                    disabled={busy || added || atLimit || addingId !== null}
                    title={added ? "Câu hỏi này đã có trong bộ đề" : atLimit ? "Section đã đủ số câu theo template." : "Thêm vào Section"}
                  >
                    {addingId === question.id ? <LoaderCircle size={14} className="spin" /> : added ? <Check size={14} /> : <Plus size={14} />}
                    {addingId === question.id ? "Đang thêm" : added ? "Đã thêm" : "Thêm"}
                  </button>
                </div>
                {expanded && (
                  <div className={styles.bankCardBody}>
                    <QuestionCandidatePreview
                      questionTypeLabel={typeNames[itemType]}
                      prompt={item.promptText ?? question.promptText ?? ""}
                      responseMode={audioItemTypes.has(itemType) ? "AUDIO" : "TEXT"}
                      attachedText={attachedText}
                      imageUrl={imageUrl}
                      audioUrl={audioUrl}
                      videoUrl={videoUrl}
                    />
                    <dl className={styles.bankMeta}>
                      <dt>Dạng câu</dt><dd>{typeNames[itemType]}</dd>
                      <dt>Kỹ năng</dt><dd>{skillNames[question.skillTag]}</dd>
                      <dt>Unit</dt><dd>{item.unitId ? `#${item.unitId}` : "Chưa gắn"}</dd>
                      <dt>Kỳ</dt><dd>{question.semester ? `${question.semester.name} (${question.semester.code})` : "Chưa gắn kỳ"}</dd>
                      <dt>Điểm tối đa</dt><dd>{Number(item.maxPoints ?? 0).toLocaleString("vi-VN")}</dd>
                    </dl>
                    {(question.data.answerKeys ?? []).length > 0 && (
                      <div className={styles.bankKeys}>
                        <b>Đáp án mẫu</b>
                        {(question.data.answerKeys ?? []).map((key, index) => <p key={index}>{key.fullMarkAnswer}{key.acceptedVariants?.length ? ` · Chấp nhận thêm: ${key.acceptedVariants.join(" · ")}` : ""}</p>)}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {!visible.length && <div className={styles.bankEmpty}>Không tìm thấy câu hỏi phù hợp trong kho môn học hoặc Section đang giới hạn dạng khác.</div>}
        </div>
      )}
      <footer className={styles.bankFooter}>
        <span>{Math.max(0, Number(section.questionCount ?? 0) - section.items.length) > 0
          ? `Thi\u1ebfu ${Math.max(0, Number(section.questionCount ?? 0) - section.items.length)} c\u00e2u \u00b7 ${availableCount} c\u00e2u c\u00f3 th\u1ec3 th\u00eam \u00b7 ${usedElsewhereCount} c\u00e2u ph\u00f9 h\u1ee3p \u0111\u00e3 \u1edf Section kh\u00e1c.`
          : `${sectionQuestions.length} c\u00e2u ph\u00f9 h\u1ee3p v\u1edbi Section \u00b7 C\u00e2u \u0111\u01b0\u1ee3c sao ch\u00e9p k\u00e8m \u0111\u00e1p \u00e1n, media v\u00e0 d\u1eef li\u1ec7u ch\u1ea5m.`}</span>
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Đóng</button>
      </footer>
    </aside>
  );
}
