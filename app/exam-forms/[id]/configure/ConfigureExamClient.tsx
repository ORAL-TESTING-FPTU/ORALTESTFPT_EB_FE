"use client";
import Portal from "@/components/exam/Portal";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Check, ChevronRight, Clock3, FileQuestion,
  ListChecks, LoaderCircle, Plus, Search, Sparkles, X,
} from "lucide-react";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import WorkspaceSidebar, { type WorkspaceAccount } from "@/components/WorkspaceSidebar";
import NotificationBell from "@/components/NotificationBell";
import { ApiError, apiFetch } from "@/lib/api";
import { clearSessionAccount, getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import ExamExportMenu from "@/components/exam/ExamExportMenu";
import ExamLifecycleBar from "@/components/exam/ExamLifecycleBar";
import { isExamLocked, lifecycleErrors, lockedMessage } from "@/lib/exam-lifecycle";
import type { BuilderAnswerKey, BuilderItem, BuilderSection, BuilderStimulus, ExamBuilderList, ExamBuilderTemplate } from "@/lib/exam-builder";

type SourceQuestion = { item: BuilderItem; section: BuilderSection; partId: number; partNo: number; partTitle: string; formTitle: string };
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

function sectionItems(template: ExamBuilderTemplate): SourceQuestion[] {
  return template.parts.flatMap((part) => part.sections.flatMap((section) =>
    section.items.map((item) => ({ item, section, partId: part.id, partNo: part.partNo, partTitle: part.title, formTitle: `${template.courseCode} · ${template.formNo}` })),
  ));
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sourceForms, setSourceForms] = useState<ExamBuilderList["data"]>([]);
  const [sourceFormId, setSourceFormId] = useState("");
  const [sourceTemplate, setSourceTemplate] = useState<ExamBuilderTemplate | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [pickerQuery, setPickerQuery] = useState("");
  const [sourcePartId, setSourcePartId] = useState("");
  const [addingItemId, setAddingItemId] = useState<number | null>(null);

  const loadTemplate = useCallback(async () => {
    if (!Number.isInteger(formId) || formId <= 0) {
      router.replace("/exam-forms");
      return;
    }
    setLoading(true);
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

  useEffect(() => {
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("oralbank:unauthorized", onUnauthorized);
    const timer = window.setTimeout(() => { void loadTemplate(); }, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("oralbank:unauthorized", onUnauthorized);
    };
  }, [loadTemplate, router]);

  const selectedSection = template?.parts.flatMap((part) => part.sections).find((section) => section.id === selectedSectionId) ?? null;
  const selectedPart = template?.parts.find((part) => part.sections.some((section) => section.id === selectedSectionId)) ?? null;
  const questionCount = template?.parts.reduce((sum, part) => sum + part.sections.reduce((sectionSum, section) => sectionSum + section.items.length, 0), 0) ?? 0;
  const sourceFormOptions: DropdownOption[] = sourceForms.map((form) => ({ value: String(form.id), label: `${form.courseCode} · ${form.formNo} — ${form.title}` }));
  const sourcePartOptions: DropdownOption[] = [{ value: "", label: "Tất cả phần thi" }, ...(sourceTemplate?.parts ?? []).map((part) => ({ value: String(part.id), label: `Phần ${String(part.partNo).padStart(2, "0")} · ${part.title}` }))];
  const sourceQuestions = useMemo(() => sourceTemplate && selectedSection
    ? sectionItems(sourceTemplate).filter(({ item, section, partId }) => section.id !== selectedSection.id &&
      (!sourcePartId || String(partId) === sourcePartId) &&
      `${item.promptText ?? ""} ${item.itemNo} ${skillNames[item.skillTag]} ${typeNames[item.type]} ${section.code}`.toLowerCase().includes(pickerQuery.trim().toLowerCase()))
    : [], [sourceTemplate, selectedSection, sourcePartId, pickerQuery]);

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

  async function openPicker() {
    if (!selectedSection) return;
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

  async function copyQuestion(source: SourceQuestion) {
    if (!template || !selectedSection) return;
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
      const targetStimuli = [...selectedSection.stimuli];

      for (const sourceStimulusId of sourceStimulusIds) {
        const sourceStimulus = linkedStimuli.get(sourceStimulusId);
        if (!sourceStimulus) continue;
        const existingStimulus = targetStimuli.find((candidate) => sameStimulus(candidate, sourceStimulus));
        if (existingStimulus) {
          stimulusMap.set(sourceStimulusId, existingStimulus.id);
          continue;
        }
        const nextOrderNo = Math.max(0, ...targetStimuli.map((stimulus) => stimulus.orderNo)) + 1;
        const createdStimulus = await apiFetch<BuilderStimulus>(`/api/v1/sections/${selectedSection.id}/stimuli`, {
          method: "POST",
          body: JSON.stringify(stimulusPayload(sourceStimulus, nextOrderNo)),
        });
        wroteData = true;
        targetStimuli.push(createdStimulus);
        stimulusMap.set(sourceStimulusId, createdStimulus.id);
      }

      const nextItemNo = Math.max(0, ...selectedSection.items.map((item) => item.itemNo)) + 1;
      const created = await apiFetch<{ id: number }>(`/api/v1/sections/${selectedSection.id}/items`, {
        method: "POST",
        body: JSON.stringify({
          itemNo: nextItemNo,
          type: source.item.type,
          skillTag: source.item.skillTag,
          questionType: source.item.questionType,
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

      setNotice(`Đã sao chép câu ${source.item.itemNo} và đáp án vào Section ${selectedSection.code}.`);
      setPickerOpen(false);
      await loadTemplate();
    } catch (cause) {
      setSourceError(createdItemId ? `Câu hỏi đã được tạo nhưng chưa sao chép đủ đáp án: ${errorMessage(cause)}` : errorMessage(cause));
      if (wroteData) await loadTemplate();
    } finally {
      setBusy(false);
      setAddingItemId(null);
    }
  }

  async function logout() {
    try { await apiFetch<void>("/api/session/logout", { method: "POST" }); }
    finally { clearSessionAccount(); router.replace("/login"); router.refresh(); }
  }

  function showAutomaticFeature() {
    setNotice("Tự động chọn câu hỏi đang được hoàn thiện; hiện bạn có thể chọn thủ công từ kho đề.");
  }

  return (
    <div className="app-shell">
      <WorkspaceSidebar account={account} active="exams" onLogout={() => void logout()} />
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><Link href="/exam-forms">Bộ đề thi</Link><ChevronRight size={14} /><b>{template?.courseCode} · {template?.formNo}</b></div>
          <div className="topbar-actions"><label className="global-search"><Search size={15} /><input aria-label="Tìm nhanh" placeholder="Tìm nhanh..." /><kbd>⌘ K</kbd></label><NotificationBell role={account?.role ?? ""} email={account?.email ?? ""} /><div className="top-avatar" title={account?.fullName}>{account?.fullName.split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase() || "U"}</div></div>
        </header>

        <div className="exam-builder-wrap">
          <div className="builder-back-row"><Link className="builder-back" href="/exam-forms"><ArrowLeft size={15} />Quay lại danh sách bộ đề</Link><span><span className="connection-dot online" />Cấu hình template</span></div>
          {error && <div className="api-error" role="alert">{error}</div>}
          {notice && <div className="management-notice"><Sparkles size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}

          {loading ? <div className="builder-loading"><LoaderCircle size={20} />Đang tải template đề thi...</div> : template ? <>
            <section className="builder-heading">
              <div><div className="eyebrow"><span className="eyebrow-dot" />{template.courseCode} <span className="eyebrow-separator">/</span> CẤU HÌNH ĐỀ</div><h1>{template.title}</h1><p>{template.formNo} · {template.parts.length} phần thi · {questionCount} câu hỏi đã xếp</p></div>
              <div className="builder-actions">{account && <ExamExportMenu examFormId={template.id} formNo={template.formNo} role={account.role} approvedRevisionNo={template.approvedRevisionNo} />}<button className="secondary-button auto-pick-button" onClick={showAutomaticFeature} disabled={isExamLocked(template.status ?? "DRAFT")} title={isExamLocked(template.status ?? "DRAFT") ? lockedMessage(template.status ?? "DRAFT") : undefined}><Sparkles size={15} />Tự động chọn</button></div>
            </section>

            {account && <ExamLifecycleBar examFormId={template.id} status={template.status ?? "DRAFT"} approvedRevisionNo={template.approvedRevisionNo} role={account.role} onChanged={(next, message) => { setTemplate((current) => current ? { ...current, status: next.status, approvedRevisionNo: next.approvedRevisionNo } : current); setNotice(message); }} />}

            <section className="builder-workspace">
              <aside className="builder-outline">
                <div className="builder-outline-header">
                  <div>
                    <span className="modal-kicker">
                      {template.template
                        ? `TEMPLATE · ${template.template.code}`
                        : "CẤU TRÚC BỘ ĐỀ"}
                    </span>
                    <h2>{template.template?.name ?? "Cấu trúc đề"}</h2>
                  </div>
                  <span className="count-pill">{template.parts.length}</span>
                </div>
                {!template.template && (
                  <p>Cấu trúc chỉ đọc vì bộ đề này chưa liên kết template.</p>
                )}
                <div className="builder-outline-scroll">
                  {template.parts.map((part) => (
                    <div className="builder-part-group" key={part.id}>
                      <div className="builder-part-title">
                        <span>{String(part.partNo).padStart(2, "0")}</span>
                        <div>
                          <b>{part.title}</b>
                          <small>
                            {part.sections.length} section · {Math.round(part.timeLimitSec / 60)} phút
                          </small>
                        </div>
                      </div>
                      <div className="builder-section-list">
                        {part.sections.map((section) => (
                          <div className="builder-section-row" key={section.id}>
                            <button
                              type="button"
                              className={`builder-section-tab ${section.id === selectedSectionId ? "selected" : ""}`}
                              onClick={() => setSelectedSectionId(section.id)}
                            >
                              <span>
                                <b>{section.code}</b>
                                <small>{section.title}</small>
                              </span>
                              <em>{section.items.length}</em>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="builder-outline-footer"><span><ListChecks size={15} />Tổng câu đã xếp</span><b>{questionCount}</b></div>
              </aside>

              <section className="builder-canvas">
                {selectedSection && selectedPart ? <>
                  <div className="builder-section-heading"><div><div className="builder-section-crumb">Phần {selectedPart.partNo} <ChevronRight size={12} /> Section {selectedSection.code}</div><h2>{selectedSection.title}</h2><p>{selectedSection.instructions}</p></div><div className="builder-section-metrics"><span><Clock3 size={14} />{Math.round(selectedSection.timeLimitSec / 60)} phút</span><span><FileQuestion size={14} />{selectedSection.items.length} câu</span><b>{Number(selectedSection.maxPoints).toLocaleString("vi-VN")} điểm</b></div></div>
                  <div className="builder-question-toolbar"><div><h3>Câu hỏi trong section</h3><span>{selectedSection.items.length} / {selectedSection.items.length || "—"} câu đã xếp</span></div><div className="builder-actions"><button className="secondary-button auto-pick-button" onClick={showAutomaticFeature} disabled={isExamLocked(template.status ?? "DRAFT")}><Sparkles size={14} />Tự động</button><button className="primary-button" onClick={() => void openPicker()} disabled={isExamLocked(template.status ?? "DRAFT")} title={isExamLocked(template.status ?? "DRAFT") ? lockedMessage(template.status ?? "DRAFT") : undefined}><Plus size={15} />Thêm câu hỏi</button></div></div>
                  <div className="builder-question-list">{selectedSection.items.map((item, index) => <article className="builder-question-card" key={item.id}><span className="builder-question-number">{String(index + 1).padStart(2, "0")}</span><div className={`question-icon ${item.type.toLowerCase()}`}><FileQuestion size={16} /></div><div className="builder-question-copy"><div className="builder-question-meta"><span>{typeNames[item.type]}</span><i />{skillNames[item.skillTag]}<i />{item.unit ? `Unit ${item.unit.unitNo}` : "Chưa gắn Unit"}</div><p>{item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><div className="builder-answer-preview">{item.answerKeys.length ? <><Check size={12} />{item.answerKeys[0].fullMarkAnswer}</> : <span>Chưa có đáp án mẫu</span>}</div></div><span className="builder-question-points">{Number(item.maxPoints).toLocaleString("vi-VN")} điểm</span></article>)}
                    {selectedSection.items.length === 0 && <div className="builder-empty"><div><FileQuestion size={21} /></div><b>Section chưa có câu hỏi</b><span>Chọn câu hỏi từ kho đề để thêm vào template này.</span></div>}
                  </div>
                </> : <div className="builder-empty"><div><ListChecks size={21} /></div><b>Template chưa có section</b><span>Đề thi hiện chưa có section để xếp câu hỏi.</span></div>}
              </section>
            </section>
          </> : <div className="builder-empty builder-page-empty"><div><FileQuestion size={21} /></div><b>Không tải được bộ đề</b><span>{error || "Kiểm tra lại bộ đề hoặc kết nối backend."}</span><button className="secondary-button" onClick={() => void loadTemplate()}>Thử lại</button></div>}
        </div>
      </main>

      {pickerOpen && <Portal><div className="modal-backdrop builder-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setPickerOpen(false); }}><section className="question-modal builder-picker">
        <div className="modal-header"><div><span className="modal-kicker">KHO CÂU HỎI</span><h2>Chọn câu cho Section {selectedSection?.code}</h2><p>Câu hỏi sẽ được sao chép vào đề; câu gốc trong kho vẫn giữ nguyên.</p></div><button className="icon-button" aria-label="Đóng" onClick={() => setPickerOpen(false)} disabled={busy}><X size={18} /></button></div>
        <div className="picker-controls"><label className="picker-search"><Search size={15} /><input value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Tìm theo nội dung, dạng câu hoặc kỹ năng..." /></label><DropdownSelect className="picker-form-select" ariaLabel="Chọn bộ đề nguồn" value={sourceFormId} options={sourceFormOptions} onChange={(value) => { const id = Number(value); setSourceFormId(value); setSourcePartId(""); setSourceTemplate(null); void loadSourceForm(id); }} disabled={pickerLoading || sourceFormOptions.length === 0} placeholder="Chọn bộ đề nguồn" /><DropdownSelect className="picker-part-select" ariaLabel="Lọc câu hỏi theo phần thi" value={sourcePartId} options={sourcePartOptions} onChange={setSourcePartId} disabled={sourceLoading || !sourceTemplate} /></div>
        {sourceError && <div className="api-error" role="alert">{sourceError}</div>}
        {pickerLoading || sourceLoading ? <div className="picker-loading"><LoaderCircle size={18} />Đang tải câu hỏi từ kho đề...</div> : <div className="picker-question-list">{sourceQuestions.map((source) => <article className="picker-question-card" key={`${source.formTitle}-${source.item.id}`}><div className={`question-icon ${source.item.type.toLowerCase()}`}><FileQuestion size={16} /></div><div className="picker-question-copy"><div className="builder-question-meta"><span>{source.formTitle}</span><i />Phần {source.partNo} · {source.partTitle}<i />Section {source.section.code}</div><p>{source.item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><div className="builder-question-meta"><span>{typeNames[source.item.type]}</span><i />{skillNames[source.item.skillTag]}<i />{Number(source.item.maxPoints).toLocaleString("vi-VN")} điểm</div></div><button className="picker-add-button" onClick={() => void copyQuestion(source)} disabled={busy}><span>{addingItemId === source.item.id ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}</span>{addingItemId === source.item.id ? "Đang thêm" : "Thêm"}</button></article>)}
          {!sourceLoading && !pickerLoading && sourceQuestions.length === 0 && <div className="picker-empty">{sourceTemplate ? "Không tìm thấy câu hỏi phù hợp trong bộ đề nguồn này." : "Chọn một bộ đề để tải kho câu hỏi."}</div>}
        </div>}
        <div className="picker-footer"><span><Sparkles size={13} />Sao chép cả câu hỏi và đáp án mẫu; câu nguồn không bị thay đổi.</span><button className="secondary-button" onClick={() => setPickerOpen(false)} disabled={busy}>Đóng</button></div>
      </section></div></Portal>}
    </div>
  );
}
