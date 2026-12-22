import { useId, useState, type FormEvent } from "react";
import ClozeAuthoringEditor from "@/components/question-bank/ClozeAuthoringEditor";
import DynamicAuthoringFields from "@/components/question-bank/DynamicAuthoringFields";
import { apiFetch } from "@/lib/api";
import type { BuilderItem, BuilderStimulus } from "@/lib/exam-builder";
import { validateQuestionAuthoringFields } from "@/lib/question-engine";
import styles from "./exam.module.css";

export default function ExamBankQuestionEditor({ item, sharedPassage, passageUsedByOtherQuestions = false, onSaved, onCancel }: {
  item: BuilderItem;
  sharedPassage?: Pick<BuilderStimulus, "id" | "content">;
  passageUsedByOtherQuestions?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const passageInputId = useId();
  const passageHintId = `${passageInputId}-hint`;
  const [passage, setPassage] = useState(sharedPassage?.content ?? "");
  const passageChanged = sharedPassage !== undefined && passage.trim() !== (sharedPassage.content ?? "").trim();
  const [prompt, setPrompt] = useState(item.promptText ?? "");
  const [authoringData, setAuthoringData] = useState(item.authoringData ?? {});
  const [answers, setAnswers] = useState(item.answerKeys);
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
    if (!configurationFields) return [field];
    const configured = configurationFields.find(({ key, enabled }) => key === field.key && enabled);
    return configured ? [{ ...field, required: configured.required ?? field.required }] : [];
  });
  const cloze = Boolean(isFromBank || item.authoringData) && (item.questionType === "CLOZE" || item.questionFormatCode === "CLOZE");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (passageChanged && !passage.trim()) {
      setError("Nhập nội dung tư liệu văn bản trước khi lưu.");
      return;
    }
    const contentChanged = (fields.length > 0 || cloze) && JSON.stringify(authoringData) !== JSON.stringify(item.authoringData ?? {});
    const validation = contentChanged ? validateQuestionAuthoringFields(fields, authoringData) : null;
    if (validation) { setError(validation); return; }

    const textFields = fields.filter((field) => ["TEXT", "TEXTAREA", "RICH_TEXT"].includes(field.type));
    const mainText = textFields.find((field) => item.authoringData?.[field.key] === item.promptText) ?? textFields[0];
    const updatedPrompt = cloze ? authoringData.prompt : mainText ? authoringData[mainText.key] : prompt;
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

    if (!saveChoiceChanged && !passageChanged && !contentChanged && prompt === (item.promptText ?? "") && answers === item.answerKeys) {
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

  return <form className={styles.questionEditForm} onSubmit={save}>
    <div className={`builder-question-detail-scroll ${styles.questionEdit}`}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {sharedPassage && <div className={styles.field}>
        <label htmlFor={passageInputId}>Tư liệu đính kèm · Văn bản</label>
        <textarea id={passageInputId} value={passage} onChange={(event) => setPassage(event.target.value)} rows={5} aria-describedby={passageUsedByOtherQuestions ? passageHintId : undefined} disabled={busy} />
        {passageUsedByOtherQuestions && <small id={passageHintId}>Tư liệu này được nhiều câu trong đề sử dụng. Chỉnh sửa sẽ áp dụng cho các câu đó.</small>}
      </div>}
      {cloze ? <ClozeAuthoringEditor value={authoringData} onChange={setAuthoringData} />
        : fields.length > 0 ? <DynamicAuthoringFields fields={fields} value={authoringData} onChange={setAuthoringData} />
        : <label className={styles.field}>{sharedPassage ? "Lời dẫn câu hỏi" : "Nội dung câu hỏi"}<textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} /></label>}
      {!cloze && answers.map((answer, index) => <label key={answer.id} className={styles.field}>
        Đáp án {index + 1}
        <textarea required rows={2} value={answer.fullMarkAnswer} onChange={(event) => {
          const fullMarkAnswer = event.target.value;
          setAnswers((current) => current.map((entry) => entry.id === answer.id ? { ...entry, fullMarkAnswer } : entry));
        }} />
      </label>)}
      {!cloze && item.responseMode === "WRITE" && answers.length === 0 && <button type="button" className={styles.btn} onClick={() =>
        setAnswers([{ id: -1, fullMarkAnswer: "", acceptedVariants: [], partialAnswer: null, partialPoints: null, notes: null }])
      }>Thêm đáp án</button>}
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
