"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Check, ChevronRight, Clock3, FileQuestion,
  ListChecks, LoaderCircle, Plus, Search, Settings2, Sparkles, Trash2, X,
} from "lucide-react";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import WorkspaceSidebar, { type WorkspaceAccount } from "@/components/WorkspaceSidebar";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import NotificationBell from "@/components/NotificationBell";
import { ApiError, apiFetch } from "@/lib/api";
import { clearSessionAccount, getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import type { BuilderAnswerKey, BuilderItem, BuilderPart, BuilderSection, BuilderStimulus, ExamBuilderList, ExamBuilderTemplate } from "@/lib/exam-builder";

type SourceQuestion = { item: BuilderItem; section: BuilderSection; partId: number; partNo: number; partTitle: string; formTitle: string };
type StructureEditor = { kind: "part"; part: BuilderPart | null } | { kind: "section"; part: BuilderPart; section: BuilderSection | null };

const partSkillOptions: DropdownOption[] = [
  { value: "VOCAB_GRAMMAR", label: "Vocabulary and Grammar" },
  { value: "READ_LISTEN", label: "Read, Listen and Answer" },
  { value: "WRITE", label: "Writing" },
  { value: "SPEAK", label: "Speaking" },
];

const skillNames: Record<BuilderItem["skillTag"], string> = {
  VOCABULARY: "Từ vựng", GRAMMAR: "Ngữ pháp", READING: "Reading", LISTENING: "Listening",
  INTEGRATED: "Integrated", WRITING: "Writing", SPEAKING: "Speaking",
};
const typeNames: Record<BuilderItem["type"], string> = {
  BLANK: "Điền từ", QUESTION: "Câu hỏi", WRITING: "Bài viết",
  REPRODUCTION: "Tái hiện", ROLE_PLAY: "Đóng vai", FOLLOW_UP: "Phỏng vấn",
};

function errorMessage(error: unknown) {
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
  const [structureEditor, setStructureEditor] = useState<StructureEditor | null>(null);
  const [confirmStructureDelete, setConfirmStructureDelete] = useState(false);
  const [savingStructure, setSavingStructure] = useState(false);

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

  async function saveStructure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!structureEditor) return;
    const formData = new FormData(event.currentTarget);
    setSavingStructure(true);
    setError("");
    try {
      if (structureEditor.kind === "part") {
        const body = {
          partNo: Number(formData.get("partNo")),
          title: String(formData.get("title")).trim(),
          skill: String(formData.get("skill")),
          description: String(formData.get("description") ?? "").trim() || null,
          timeLimitSec: Math.round(Number(formData.get("timeLimitMin")) * 60),
          weightPct: Number(formData.get("weightPct")),
          rawPoints: Number(formData.get("rawPoints")),
          unitIds: structureEditor.part?.units.map(({ unit }) => unit.id) ?? [],
        };
        if (structureEditor.part) {
          await apiFetch(`/api/v1/parts/${structureEditor.part.id}`, { method: "PATCH", body: JSON.stringify(body) });
          setNotice("Đã cập nhật phần thi.");
        } else {
          await apiFetch(`/api/v1/exam-forms/${formId}/parts`, { method: "POST", body: JSON.stringify(body) });
          setNotice("Đã thêm phần thi.");
        }
      } else {
        const prepTime = String(formData.get("prepTimeMin") ?? "").trim();
        const dependency = String(formData.get("dependsOnSectionId") ?? "").trim();
        const body = {
          code: String(formData.get("code")).trim(),
          orderNo: Number(formData.get("orderNo")),
          title: String(formData.get("title")).trim(),
          instructions: String(formData.get("instructions")).trim(),
          prepTimeSec: prepTime ? Math.round(Number(prepTime) * 60) : null,
          timeLimitSec: Math.round(Number(formData.get("timeLimitMin")) * 60),
          maxPoints: Number(formData.get("maxPoints")),
          dependsOnSectionId: dependency ? Number(dependency) : null,
        };
        if (structureEditor.section) {
          await apiFetch(`/api/v1/sections/${structureEditor.section.id}`, { method: "PATCH", body: JSON.stringify(body) });
          setNotice("Đã cập nhật section.");
        } else {
          const created = await apiFetch<{ id: number }>(`/api/v1/parts/${structureEditor.part.id}/sections`, {
            method: "POST",
            body: JSON.stringify(body),
          });
          setSelectedSectionId(created.id);
          setNotice("Đã thêm section.");
        }
      }
      setStructureEditor(null);
      await loadTemplate();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSavingStructure(false);
    }
  }

  async function deleteStructure() {
    if (!structureEditor) return;
    const isPart = structureEditor.kind === "part";
    const target = isPart ? structureEditor.part : structureEditor.section;
    if (!target) return;
    setSavingStructure(true);
    setError("");
    try {
      const endpoint = isPart ? "/api/v1/parts/" + target.id : "/api/v1/sections/" + target.id;
      await apiFetch(endpoint, { method: "DELETE" });
      setConfirmStructureDelete(false);
      setStructureEditor(null);
      setNotice(isPart ? "Đã xóa phần thi và nội dung bên trong." : "Đã xóa section và nội dung bên trong.");
      await loadTemplate();
    } catch (cause) {
      setConfirmStructureDelete(false);
      setError(errorMessage(cause));
    } finally {
      setSavingStructure(false);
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
              <div className="builder-actions"><button className="secondary-button auto-pick-button" onClick={showAutomaticFeature}><Sparkles size={15} />Tự động chọn</button></div>
            </section>

            <section className="builder-workspace">
              <aside className="builder-outline">
                <div className="builder-outline-header"><div><span className="modal-kicker">TEMPLATE ĐỀ THI</span><h2>Cấu trúc đề</h2></div><div className="builder-outline-header-actions"><button type="button" className="builder-icon-action" aria-label="Thêm phần thi" title="Thêm phần thi" onClick={() => setStructureEditor({ kind: "part", part: null })}><Plus size={15} /></button><span className="count-pill">{template.parts.length}</span></div></div>
                <div className="builder-outline-scroll">{template.parts.map((part) => <div className="builder-part-group" key={part.id}><div className="builder-part-title"><span>{String(part.partNo).padStart(2, "0")}</span><div><b>{part.title}</b><small>{part.sections.length} section · {Math.round(part.timeLimitSec / 60)} phút</small></div><div className="builder-structure-actions"><button type="button" className="builder-icon-action" aria-label={`Sửa phần ${part.partNo}`} title="Sửa phần" onClick={() => setStructureEditor({ kind: "part", part })}><Settings2 size={13} /></button><button type="button" className="builder-icon-action" aria-label={`Thêm section vào phần ${part.partNo}`} title="Thêm section" onClick={() => setStructureEditor({ kind: "section", part, section: null })}><Plus size={13} /></button></div></div><div className="builder-section-list">{part.sections.map((section) => <div className="builder-section-row" key={section.id}><button type="button" className={`builder-section-tab ${section.id === selectedSectionId ? "selected" : ""}`} onClick={() => setSelectedSectionId(section.id)}><span><b>{section.code}</b><small>{section.title}</small></span><em>{section.items.length}</em></button><button type="button" className="builder-icon-action" aria-label={`Sửa section ${section.code}`} title="Sửa section" onClick={() => setStructureEditor({ kind: "section", part, section })}><Settings2 size={12} /></button></div>)}</div></div>)}</div>
                <div className="builder-outline-footer"><span><ListChecks size={15} />Tổng câu đã xếp</span><b>{questionCount}</b></div>
              </aside>

              <section className="builder-canvas">
                {selectedSection && selectedPart ? <>
                  <div className="builder-section-heading"><div><div className="builder-section-crumb">Phần {selectedPart.partNo} <ChevronRight size={12} /> Section {selectedSection.code}</div><h2>{selectedSection.title}</h2><p>{selectedSection.instructions}</p></div><div className="builder-section-metrics"><span><Clock3 size={14} />{Math.round(selectedSection.timeLimitSec / 60)} phút</span><span><FileQuestion size={14} />{selectedSection.items.length} câu</span><b>{Number(selectedSection.maxPoints).toLocaleString("vi-VN")} điểm</b></div></div>
                  <div className="builder-question-toolbar"><div><h3>Câu hỏi trong section</h3><span>{selectedSection.items.length} / {selectedSection.items.length || "—"} câu đã xếp</span></div><div className="builder-actions"><button className="secondary-button auto-pick-button" onClick={showAutomaticFeature}><Sparkles size={14} />Tự động</button><button className="primary-button" onClick={() => void openPicker()}><Plus size={15} />Thêm câu hỏi</button></div></div>
                  <div className="builder-question-list">{selectedSection.items.map((item, index) => <article className="builder-question-card" key={item.id}><span className="builder-question-number">{String(index + 1).padStart(2, "0")}</span><div className={`question-icon ${item.type.toLowerCase()}`}><FileQuestion size={16} /></div><div className="builder-question-copy"><div className="builder-question-meta"><span>{typeNames[item.type]}</span><i />{skillNames[item.skillTag]}<i />{item.unit ? `Unit ${item.unit.unitNo}` : "Chưa gắn Unit"}</div><p>{item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><div className="builder-answer-preview">{item.answerKeys.length ? <><Check size={12} />{item.answerKeys[0].fullMarkAnswer}</> : <span>Chưa có đáp án mẫu</span>}</div></div><span className="builder-question-points">{Number(item.maxPoints).toLocaleString("vi-VN")} điểm</span></article>)}
                    {selectedSection.items.length === 0 && <div className="builder-empty"><div><FileQuestion size={21} /></div><b>Section chưa có câu hỏi</b><span>Chọn câu hỏi từ kho đề để thêm vào template này.</span></div>}
                  </div>
                </> : <div className="builder-empty"><div><ListChecks size={21} /></div><b>Template chưa có section</b><span>Đề thi hiện chưa có section để xếp câu hỏi.</span></div>}
              </section>
            </section>
          </> : <div className="builder-empty builder-page-empty"><div><FileQuestion size={21} /></div><b>Không tải được bộ đề</b><span>{error || "Kiểm tra lại bộ đề hoặc kết nối backend."}</span><button className="secondary-button" onClick={() => void loadTemplate()}>Thử lại</button></div>}
        </div>
      </main>

      {structureEditor && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingStructure) setStructureEditor(null); }}>
        <form className="question-modal structure-editor-modal" onSubmit={saveStructure}>
          <div className="modal-header">
            <div><span className="modal-kicker">CHỈNH SỬA CẤU TRÚC</span><h2>{structureEditor.kind === "part" ? structureEditor.part ? "Sửa phần thi" : "Thêm phần thi" : structureEditor.section ? "Sửa section" : "Thêm section"}</h2><p>Thay đổi sẽ được lưu trực tiếp vào bộ đề.</p></div>
            <button type="button" className="icon-button" onClick={() => setStructureEditor(null)} aria-label="Đóng" disabled={savingStructure}><X size={18} /></button>
          </div>
          {structureEditor.kind === "part" ? <div className="form-grid">
            <label>Số phần<input name="partNo" type="number" min="1" step="1" required defaultValue={structureEditor.part?.partNo ?? (Math.max(0, ...(template?.parts.map((part) => part.partNo) ?? [])) + 1)} /></label>
            <label>Kỹ năng<DropdownSelect name="skill" ariaLabel="Kỹ năng phần thi" className="dropdown-field" defaultValue={structureEditor.part?.skill ?? "VOCAB_GRAMMAR"} options={partSkillOptions} /></label>
            <label className="form-full">Tên phần<input name="title" required defaultValue={structureEditor.part?.title ?? ""} placeholder="Ví dụ: Vocabulary and Grammar" /></label>
            <label className="form-full">Mô tả<textarea name="description" rows={2} defaultValue={structureEditor.part?.description ?? ""} /></label>
            <label>Thời lượng (phút)<input name="timeLimitMin" type="number" min="0.1" step="0.1" required defaultValue={structureEditor.part ? structureEditor.part.timeLimitSec / 60 : 5} /></label>
            <label>Tỷ trọng (%)<input name="weightPct" type="number" min="0" step="0.1" required defaultValue={structureEditor.part ? Number(structureEditor.part.weightPct) : 0} /></label>
            <label>Điểm phần<input name="rawPoints" type="number" min="0" step="0.5" required defaultValue={structureEditor.part ? Number(structureEditor.part.rawPoints) : 0} /></label>
          </div> : <div className="form-grid">
            <label>Mã section<input name="code" required maxLength={10} defaultValue={structureEditor.section?.code ?? ""} placeholder="Ví dụ: 1 hoặc 2.1" /></label>
            <label>Thứ tự<input name="orderNo" type="number" min="1" step="1" required defaultValue={structureEditor.section?.orderNo ?? (Math.max(0, ...structureEditor.part.sections.map((section) => section.orderNo)) + 1)} /></label>
            <label className="form-full">Tên section<input name="title" required defaultValue={structureEditor.section?.title ?? ""} /></label>
            <label className="form-full">Hướng dẫn<textarea name="instructions" required rows={3} defaultValue={structureEditor.section?.instructions ?? ""} /></label>
            <label>Thời gian chuẩn bị (phút)<input name="prepTimeMin" type="number" min="0" step="0.1" defaultValue={structureEditor.section?.prepTimeSec === null || structureEditor.section?.prepTimeSec === undefined ? "" : structureEditor.section.prepTimeSec / 60} /></label>
            <label>Thời gian làm (phút)<input name="timeLimitMin" type="number" min="0.1" step="0.1" required defaultValue={structureEditor.section ? structureEditor.section.timeLimitSec / 60 : 1} /></label>
            <label>Điểm tối đa<input name="maxPoints" type="number" min="0" step="0.5" required defaultValue={structureEditor.section ? Number(structureEditor.section.maxPoints) : 1} /></label>
            <label className="form-full">Phụ thuộc section<DropdownSelect name="dependsOnSectionId" ariaLabel="Section phụ thuộc" className="dropdown-field" defaultValue={structureEditor.section?.dependsOnSectionId ? String(structureEditor.section.dependsOnSectionId) : ""} options={[{ value: "", label: "Không phụ thuộc" }, ...(template?.parts.flatMap((part) => part.sections) ?? []).filter((section) => section.id !== structureEditor.section?.id).map((section) => ({ value: String(section.id), label: `${section.code} · ${section.title}` }))]} /></label>
          </div>}
          <div className="modal-footer">{(structureEditor.kind === "part" ? structureEditor.part !== null : structureEditor.section !== null) && <button type="button" className="structure-delete-button" onClick={() => setConfirmStructureDelete(true)} disabled={savingStructure}><Trash2 size={14} />Xóa {structureEditor.kind === "part" ? "phần thi" : "section"}</button>}<button type="button" className="secondary-button" onClick={() => setStructureEditor(null)} disabled={savingStructure}>Hủy</button><button type="submit" className="primary-button" disabled={savingStructure}><Settings2 size={15} />{savingStructure ? "Đang lưu..." : "Lưu cấu trúc"}</button></div>
        </form>
      </div>}

      {confirmStructureDelete && structureEditor && <ConfirmDeleteDialog title={structureEditor.kind === "part" ? "Xóa phần thi?" : "Xóa section?"} subject={structureEditor.kind === "part" ? `Phần ${structureEditor.part?.partNo} · ${structureEditor.part?.title}` : `Section ${structureEditor.section?.code} · ${structureEditor.section?.title}`} description={structureEditor.kind === "part" ? "Phần thi này cùng toàn bộ nội dung bên trong sẽ bị xóa." : "Section này cùng toàn bộ nội dung bên trong sẽ bị xóa."} warning={structureEditor.kind === "part" ? "Các section, câu hỏi và nội dung liên quan của phần thi sẽ bị xóa. Thao tác này không thể hoàn tác." : "Câu hỏi, stimuli và lời nhắc giám khảo trong section sẽ bị xóa. Thao tác này không thể hoàn tác."} confirmLabel={structureEditor.kind === "part" ? "Xóa phần thi" : "Xóa section"} busy={savingStructure} onCancel={() => setConfirmStructureDelete(false)} onConfirm={() => void deleteStructure()} />}
      {pickerOpen && <div className="modal-backdrop builder-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setPickerOpen(false); }}><section className="question-modal builder-picker">
        <div className="modal-header"><div><span className="modal-kicker">KHO CÂU HỎI</span><h2>Chọn câu cho Section {selectedSection?.code}</h2><p>Câu hỏi sẽ được sao chép vào đề; câu gốc trong kho vẫn giữ nguyên.</p></div><button className="icon-button" aria-label="Đóng" onClick={() => setPickerOpen(false)} disabled={busy}><X size={18} /></button></div>
        <div className="picker-controls"><label className="picker-search"><Search size={15} /><input value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Tìm theo nội dung, dạng câu hoặc kỹ năng..." /></label><DropdownSelect className="picker-form-select" ariaLabel="Chọn bộ đề nguồn" value={sourceFormId} options={sourceFormOptions} onChange={(value) => { const id = Number(value); setSourceFormId(value); setSourcePartId(""); setSourceTemplate(null); void loadSourceForm(id); }} disabled={pickerLoading || sourceFormOptions.length === 0} placeholder="Chọn bộ đề nguồn" /><DropdownSelect className="picker-part-select" ariaLabel="Lọc câu hỏi theo phần thi" value={sourcePartId} options={sourcePartOptions} onChange={setSourcePartId} disabled={sourceLoading || !sourceTemplate} /></div>
        {sourceError && <div className="api-error" role="alert">{sourceError}</div>}
        {pickerLoading || sourceLoading ? <div className="picker-loading"><LoaderCircle size={18} />Đang tải câu hỏi từ kho đề...</div> : <div className="picker-question-list">{sourceQuestions.map((source) => <article className="picker-question-card" key={`${source.formTitle}-${source.item.id}`}><div className={`question-icon ${source.item.type.toLowerCase()}`}><FileQuestion size={16} /></div><div className="picker-question-copy"><div className="builder-question-meta"><span>{source.formTitle}</span><i />Phần {source.partNo} · {source.partTitle}<i />Section {source.section.code}</div><p>{source.item.promptText || "Câu hỏi chưa có nội dung hiển thị."}</p><div className="builder-question-meta"><span>{typeNames[source.item.type]}</span><i />{skillNames[source.item.skillTag]}<i />{Number(source.item.maxPoints).toLocaleString("vi-VN")} điểm</div></div><button className="picker-add-button" onClick={() => void copyQuestion(source)} disabled={busy}><span>{addingItemId === source.item.id ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}</span>{addingItemId === source.item.id ? "Đang thêm" : "Thêm"}</button></article>)}
          {!sourceLoading && !pickerLoading && sourceQuestions.length === 0 && <div className="picker-empty">{sourceTemplate ? "Không tìm thấy câu hỏi phù hợp trong bộ đề nguồn này." : "Chọn một bộ đề để tải kho câu hỏi."}</div>}
        </div>}
        <div className="picker-footer"><span><Sparkles size={13} />Sao chép cả câu hỏi và đáp án mẫu; câu nguồn không bị thay đổi.</span><button className="secondary-button" onClick={() => setPickerOpen(false)} disabled={busy}>Đóng</button></div>
      </section></div>}
    </div>
  );
}
