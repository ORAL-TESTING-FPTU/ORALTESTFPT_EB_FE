import { useEffect, useId, useState, type FormEvent } from "react";
import DropdownSelect from "@/components/DropdownSelect";
import ClozeAuthoringEditor from "@/components/question-bank/ClozeAuthoringEditor";
import DynamicAuthoringFields, { isAuthoringFieldVisible } from "@/components/question-bank/DynamicAuthoringFields";
import { apiFetch } from "@/lib/api";
import type { BuilderItem, BuilderStimulus } from "@/lib/exam-builder";
import { AudioLines, FileText, ImagePlus, Trash2 } from "@/lib/icons";
import { validateQuestionAuthoringFields } from "@/lib/question-engine";
import { getActiveSubjects } from "@/lib/subject-workspace";
import styles from "./exam.module.css";

const gradingFieldKeys = new Set([
  "acceptedAnswers", "answers", "correctAnswer", "caseSensitive", "tolerance", "unit", "allowMultiple",
]);
const responseFieldKeys = new Set(["responseGuidance", "wordLimit"]);

const attachmentLabels = { TEXT: "Văn bản", AUDIO: "Audio", IMAGE: "Hình ảnh" };
const attachmentIcons = { TEXT: FileText, AUDIO: AudioLines, IMAGE: ImagePlus };
type AttachmentKind = keyof typeof attachmentLabels;
type AttachmentDraft = { key: number; id?: number; type: AttachmentKind; value: string; previousValue?: string | null; title?: string | null };
type MediaKind = "AUDIO" | "IMAGE";
type MediaAsset = { url: string; fileName: string };
type MediaLibrary = { files: MediaAsset[]; error?: boolean };

function AttachmentMediaSelect({ label, type, value, library, onChange, disabled, allowClear = false }: {
  label: string;
  type: MediaKind;
  value: string;
  library: MediaLibrary | null;
  onChange: (value: string) => void;
  disabled: boolean;
  allowClear?: boolean;
}) {
  const files = library?.files ?? [];
  const options = files.map(({ url, fileName }) => ({ value: url, label: fileName }));
  if (value && !files.some(({ url }) => url === value)) options.unshift({ value, label: "Tệp đang gắn" });
  if (value && allowClear) options.unshift({ value: "", label: "Bỏ tệp đang gắn" });
  const mediaName = attachmentLabels[type].toLocaleLowerCase("vi");
  const placeholder = !library ? "Đang tải thư viện…" : library.error ? "Không tải được thư viện" : !files.length ? "Thư viện chưa có tệp" : `Chọn ${mediaName} từ thư viện`;
  return (
    <div className={styles.field}>
      <span>{label}</span>
      <DropdownSelect className="dropdown-field" matchTriggerWidth ariaLabel={label} value={value} options={options} placeholder={placeholder} onChange={onChange} disabled={disabled || !options.length} />
      {value && <details className={styles.attachmentPreview}>
        <summary>Xem trước {mediaName}</summary>
        {type === "IMAGE"
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={value} alt={label} />
          : <audio src={value} controls preload="none" />}
      </details>}
    </div>
  );
}

function existingAttachments(item: BuilderItem, host?: BuilderStimulus): AttachmentDraft[] {
  const linked = item.stimuli.map(({ stimulus }) => stimulus).filter(({ id }) => id !== host?.id);
  const visible = host && host.type !== "TEXT" ? [host, ...linked] : linked;
  return visible.flatMap((stimulus) => {
    const { id, type, title } = stimulus;
    if (type !== "TEXT" && type !== "AUDIO" && type !== "IMAGE") return [];
    const previousValue = (type === "TEXT" ? stimulus.content : type === "AUDIO" ? stimulus.audioUrl : stimulus.imageUrl) ?? null;
    return [{ key: id, id, type, value: previousValue ?? "", previousValue, title }];
  });
}

export default function ExamBankQuestionEditor({ item, courseCode, hostStimulus, passageUsedByOtherQuestions = false, onSaved, onCancel }: {
  item: BuilderItem;
  courseCode: string;
  hostStimulus?: BuilderStimulus;
  passageUsedByOtherQuestions?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const passageInputId = useId();
  const passageHintId = `${passageInputId}-hint`;
  const sharedPassage = hostStimulus?.type === "TEXT" ? hostStimulus : undefined;
  const [passage, setPassage] = useState(sharedPassage?.content ?? "");
  const passageChanged = sharedPassage !== undefined && passage.trim() !== (sharedPassage.content ?? "").trim();
  const [prompt, setPrompt] = useState(item.promptText ?? "");
  const [authoringData, setAuthoringData] = useState(item.authoringData ?? {});
  const [answers, setAnswers] = useState(item.answerKeys);
  const [attachments, setAttachments] = useState(() => existingAttachments(item, hostStimulus));
  const [nextAttachmentKey, setNextAttachmentKey] = useState(-1);
  const [directImage, setDirectImage] = useState(item.imageUrl ?? "");
  const [directAudio, setDirectAudio] = useState(item.audioUrl ?? "");
  const [libraries, setLibraries] = useState<Record<MediaKind, MediaLibrary | null>>({ AUDIO: null, IMAGE: null });
  const [saveAsNewQuestion, setSaveAsNewQuestion] = useState(item.saveAsNewQuestion ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isFromBank = item.originType === "QUESTION_BANK" && item.sourceQuestionBankId != null;
  const canSaveAsNewQuestion = isFromBank || item.originType === "LEGACY";
  const saveChoiceChanged = canSaveAsNewQuestion && saveAsNewQuestion !== (item.saveAsNewQuestion ?? false);
  const snapshot = isFromBank || item.authoringData ? item.questionFormatSnapshot : undefined;
  const definition = snapshot?.engineDefinition?.definition ?? snapshot?.questionType?.definition;
  const configurationFields = snapshot?.definition?.fields;
  const fields = (definition?.fields ?? []).flatMap((field) => {
    const configured = configurationFields?.find(({ key, enabled }) => key === field.key && enabled);
    if (configurationFields && !configured) return [];
    const children = field.key === "answers" && field.type === "REPEATABLE_GROUP"
      ? field.children?.map((child) => child.key === "correct" && child.type === "BOOLEAN" ? { ...child, required: false } : child)
      : field.children;
    return [{ ...field, children, required: configured?.required ?? field.required }];
  });
  const cloze = Boolean(isFromBank || item.authoringData) && (item.questionType === "CLOZE" || item.questionFormatCode === "CLOZE");
  const mediaFields = fields.filter((field) => field.type === "AUDIO" || field.type === "IMAGE");
  const contentFields = fields.filter((field) => !gradingFieldKeys.has(field.key) && !responseFieldKeys.has(field.key) && !mediaFields.includes(field));
  const legacyImage = Boolean(item.imageUrl) && !mediaFields.some(({ type }) => type === "IMAGE");
  const legacyAudio = Boolean(item.audioUrl) && !mediaFields.some(({ type }) => type === "AUDIO");
  const responseFields = fields.filter((field) => responseFieldKeys.has(field.key));
  const gradingFields = fields.filter((field) => gradingFieldKeys.has(field.key));
  const numericAnswer = gradingFields.some((field) => field.key === "correctAnswer" && field.type === "NUMBER");
  const usesConfiguredAnswers = gradingFields.some((field) => ["acceptedAnswers", "answers", "correctAnswer"].includes(field.key));
  const canAddAnswer = item.responseMode === "WRITE" && answers.length === 0 && !usesConfiguredAnswers;
  const textFields = contentFields.filter((field) => ["TEXT", "TEXTAREA", "RICH_TEXT"].includes(field.type));
  const mainText = textFields.find((field) => field.key === "prompt")
    ?? textFields.find((field) => item.authoringData?.[field.key] === item.promptText)
    ?? textFields[0];
  const promptFields = contentFields.filter((field) => field === mainText);
  const extraContentFields = contentFields.filter((field) => field !== mainText);

  useEffect(() => {
    let active = true;
    const loadLibrary = async (type: MediaKind, subjectId: number) => {
      const route = type === "AUDIO" ? "audio-library" : "image-library";
      const { data } = await apiFetch<{ data: MediaAsset[] }>(`/api/v1/${route}?subjectId=${subjectId}`);
      if (active) setLibraries((current) => ({ ...current, [type]: { files: data } }));
    };
    const markUnavailable = (type: MediaKind) => {
      if (active) setLibraries((current) => ({ ...current, [type]: { files: [], error: true } }));
    };
    void getActiveSubjects().then((subjects) => {
      if (!active) return;
      const subject = subjects.find(({ code }) => code.toUpperCase() === courseCode.toUpperCase());
      if (!subject) throw new Error("Subject not found");
      void loadLibrary("AUDIO", subject.id).catch(() => markUnavailable("AUDIO"));
      void loadLibrary("IMAGE", subject.id).catch(() => markUnavailable("IMAGE"));
    }).catch(() => {
      markUnavailable("AUDIO");
      markUnavailable("IMAGE");
    });
    return () => { active = false; };
  }, [courseCode]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (passageChanged && !passage.trim()) {
      setError("Nhập nội dung tư liệu văn bản trước khi lưu.");
      return;
    }
    const attachmentEdits = attachments
      .map(({ id, type, previousValue, value }) => ({ id, type, previousValue, value: value.trim() }))
      .filter(({ id, value, previousValue }) => id === undefined || value !== (previousValue ?? "").trim());
    if (attachmentEdits.some(({ type, value }) => !value || (type !== "TEXT" && !/^https?:\/\//iu.test(value)))) {
      setError("Nhập nội dung văn bản hoặc chọn audio, hình ảnh từ thư viện.");
      return;
    }
    const directMediaUpdates = {
      ...(legacyImage && directImage.trim() !== (item.imageUrl ?? "").trim() ? { imageUrl: directImage.trim() || null } : {}),
      ...(legacyAudio && directAudio.trim() !== (item.audioUrl ?? "").trim() ? { audioUrl: directAudio.trim() || null } : {}),
    };
    const contentChanged = (fields.length > 0 || cloze) && JSON.stringify(authoringData) !== JSON.stringify(item.authoringData ?? {});
    const validation = contentChanged ? validateQuestionAuthoringFields(fields, authoringData) : null;
    if (validation) { setError(validation); return; }

    const updatedPrompt = cloze ? authoringData.prompt : mainText ? authoringData[mainText.key] ?? prompt : prompt;
    const gaps = cloze && Array.isArray(authoringData.gaps) ? [...authoringData.gaps].sort((a, b) => Number(a.gapNo) - Number(b.gapNo)) : [];
    const answerKeys = cloze ? gaps.map((gap) => ({
      fullMarkAnswer: String(gap.correctAnswer ?? "").trim(),
      acceptedVariants: String(gap.acceptedVariants ?? "").split("\n").map((value) => value.trim()).filter(Boolean),
      notes: `CLOZE_GAP:${gap.gapNo}${gap.caseSensitive ? ":CASE_SENSITIVE" : ""}`,
    })) : answers.map(({ fullMarkAnswer, acceptedVariants, partialAnswer, partialPoints, notes }) => ({
      fullMarkAnswer, acceptedVariants, partialAnswer, partialPoints: partialPoints === null ? null : Number(partialPoints), notes,
    }));
    const mediaUpdates = Object.fromEntries((["IMAGE", "AUDIO"] as const).flatMap((type) => {
      const field = fields.find((candidate) => candidate.type === type);
      if (!contentChanged || !field || authoringData[field.key] === item.authoringData?.[field.key]) return [];
      return [[type === "IMAGE" ? "imageUrl" : "audioUrl", authoringData[field.key] || null]];
    }));

    if (!saveChoiceChanged && !passageChanged && !contentChanged && !attachmentEdits.length
      && !Object.keys(directMediaUpdates).length && prompt === (item.promptText ?? "") && answers === item.answerKeys) {
      onCancel();
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...(saveChoiceChanged ? { saveAsNewQuestion } : {}),
          ...(passageChanged && sharedPassage ? { sharedPassage: { stimulusId: sharedPassage.id, previousContent: sharedPassage.content, content: passage.trim() } } : {}),
          ...(attachmentEdits.length ? { attachments: attachmentEdits } : {}),
          ...directMediaUpdates,
          ...(contentChanged ? { authoringData, ...mediaUpdates } : {}),
          ...(contentChanged || prompt !== (item.promptText ?? "") ? { promptText: String(updatedPrompt ?? "").trim() || null } : {}),
          ...(answers !== item.answerKeys || (cloze && contentChanged) ? { answerKeys } : {}),
          ...(cloze && contentChanged ? { maxPoints: gaps.reduce((sum, gap) => sum + Number(gap.points), 0) } : {}),
        }),
      });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể lưu câu hỏi.");
    } finally {
      setBusy(false);
    }
  }

  const attachmentFields = (
    <fieldset className={styles.questionAnswers} disabled={busy}>
      <legend>Tư liệu đính kèm</legend>
      {sharedPassage && <div className={styles.field}>
        <label htmlFor={passageInputId}>Đoạn văn dùng chung</label>
        <textarea id={passageInputId} value={passage} onChange={(event) => setPassage(event.target.value)} rows={5} aria-describedby={passageUsedByOtherQuestions ? passageHintId : undefined} />
        {passageUsedByOtherQuestions && <small id={passageHintId}>Chỉnh sửa đoạn văn này sẽ áp dụng cho các câu đang dùng chung trong đề.</small>}
      </div>}
      {mediaFields.filter((field) => isAuthoringFieldVisible(field, authoringData)).map((field) => {
        const type = field.type === "AUDIO" ? "AUDIO" : "IMAGE";
        const savedValue = authoringData[field.key];
        const canUseItemValue = mediaFields.find((entry) => entry.type === type) === field;
        const itemValue = canUseItemValue ? (type === "AUDIO" ? item.audioUrl : item.imageUrl) : null;
        return <AttachmentMediaSelect key={field.key} type={type} label={field.label} value={typeof savedValue === "string" ? savedValue : itemValue ?? ""}
          library={libraries[type]} onChange={(value) => setAuthoringData((current) => ({ ...current, [field.key]: value }))} disabled={busy} allowClear={!field.required} />;
      })}
      {legacyImage && <AttachmentMediaSelect type="IMAGE" label="Hình ảnh của câu hỏi" value={directImage} library={libraries.IMAGE} onChange={setDirectImage} disabled={busy} allowClear />}
      {legacyAudio && <AttachmentMediaSelect type="AUDIO" label="Audio của câu hỏi" value={directAudio} library={libraries.AUDIO} onChange={setDirectAudio} disabled={busy} allowClear />}
      {attachments.map((attachment) => {
        const update = (value: string) => setAttachments((current) => current.map((entry) => entry.key === attachment.key ? { ...entry, value } : entry));
        const label = attachment.title || attachmentLabels[attachment.type];
        return <div className={styles.attachmentRow} key={attachment.key}>
          {attachment.type === "TEXT"
            ? <label className={styles.field}>{label}<textarea rows={3} required={attachment.id === undefined} maxLength={12000} value={attachment.value} onChange={(event) => update(event.target.value)} /></label>
            : <AttachmentMediaSelect type={attachment.type} label={label} value={attachment.value} library={libraries[attachment.type]} onChange={update} disabled={busy} />}
          {attachment.id === undefined && (
            <button
              type="button"
              className={`${styles.btn} ${styles.attachmentAction}`}
              aria-label={`Bỏ tư liệu ${label.toLocaleLowerCase("vi")}`}
              title="Bỏ mục này"
              onClick={() => setAttachments((current) => current.filter(({ key }) => key !== attachment.key))}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>;
      })}
      <div className={styles.attachmentActions}>
        {(Object.keys(attachmentLabels) as AttachmentKind[]).map((type) => {
          const Icon = attachmentIcons[type];
          const label = `Thêm ${attachmentLabels[type].toLocaleLowerCase("vi")}`;
          return (
            <button key={type} type="button" className={`${styles.btn} ${styles.attachmentAction}`} aria-label={label} title={label} disabled={attachments.filter(({ id }) => id === undefined).length >= 20} onClick={() => {
              setAttachments((current) => [...current, { key: nextAttachmentKey, type, value: "" }]);
              setNextAttachmentKey((current) => current - 1);
            }}>
              <Icon size={18} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return <form className={styles.questionEditForm} onSubmit={save}>
    <div className={`builder-question-detail-scroll ${styles.questionEdit}`}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {cloze ? <ClozeAuthoringEditor value={authoringData} onChange={setAuthoringData} afterPassage={attachmentFields} />
        : promptFields.length > 0 ? <div className={styles.questionContent}>
            <DynamicAuthoringFields fields={promptFields} value={authoringData} onChange={setAuthoringData} />
          </div>
        : <label className={`${styles.field} ${styles.questionContent}`}>
            {sharedPassage ? "Lời dẫn câu hỏi" : "Nội dung câu hỏi"}
            <textarea rows={5} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
          </label>}
      {!cloze && attachmentFields}
      {!cloze && extraContentFields.length > 0 && <DynamicAuthoringFields fields={extraContentFields} value={authoringData} onChange={setAuthoringData} />}
      {!cloze && responseFields.length > 0 && (
        <fieldset className={styles.questionAnswers}>
          <legend>Yêu cầu trả lời</legend>
          <DynamicAuthoringFields fields={responseFields} value={authoringData} onChange={setAuthoringData} />
        </fieldset>
      )}
      {!cloze && (answers.length > 0 || canAddAnswer || gradingFields.length > 0) && (
        <fieldset className={styles.questionAnswers}>
          <legend>{responseFields.length > 0 && !usesConfiguredAnswers ? "Đáp án tham khảo" : "Đáp án"}</legend>
          {answers.map((answer, index) => (
            <label key={answer.id} className={styles.field}>
              Đáp án {index + 1}
              <textarea required rows={1} value={answer.fullMarkAnswer} onChange={(event) => {
                const fullMarkAnswer = event.target.value;
                setAnswers((current) => current.map((entry) => entry.id === answer.id ? { ...entry, fullMarkAnswer } : entry));
              }} />
            </label>
          ))}
          {canAddAnswer && <button type="button" className={styles.btn} onClick={() =>
            setAnswers([{ id: -1, fullMarkAnswer: "", acceptedVariants: [], partialAnswer: null, partialPoints: null, notes: null }])
          }>{responseFields.length > 0 ? "Thêm đáp án tham khảo" : "Thêm đáp án"}</button>}
          {gradingFields.length > 0 && <div className={numericAnswer ? styles.numericAnswerFields : undefined}>
            <DynamicAuthoringFields fields={gradingFields} value={authoringData} onChange={setAuthoringData} />
          </div>}
        </fieldset>
      )}
    </div>
    <div className={styles.questionEditFooter}>
      {canSaveAsNewQuestion && <label className={styles.questionOptIn}>
        <input type="checkbox" checked={saveAsNewQuestion} onChange={(event) => setSaveAsNewQuestion(event.target.checked)} />
        <span><strong>Lưu thành câu mới trong kho</strong><small>Khi đề được duyệt, hệ thống sẽ tạo một câu mới trong kho.{isFromBank && ` Câu nguồn #${item.sourceQuestionBankId} được giữ nguyên.`}</small></span>
      </label>}
      <div className={styles.questionEditActions}>
        <button type="button" className={styles.btn} onClick={onCancel} disabled={busy}>Hủy</button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>{busy ? "Đang lưu…" : "Lưu chỉnh sửa"}</button>
      </div>
    </div>
  </form>;
}
