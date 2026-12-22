"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, History, Lock, Power, RotateCcw, Send, XCircle } from "@/lib/icons";
import { errorText } from "@/lib/api-code";
import { actionMeta, allowedActions, fetchVersion, fetchVersions, isExamLocked, lockedMessage, lifecycleErrors, runLifecycleAction, type ExamQuestionChange, type ExamStatus, type LifecycleAction, type Role } from "@/lib/exam-lifecycle";
import ExamHistoryDialog from "./ExamHistoryDialog";
import Portal from "./Portal";
import ExamStatusBadge from "./ExamStatusBadge";
import styles from "./exam.module.css";

const icons: Record<LifecycleAction, typeof Send> = { submit: Send, approve: CheckCircle2, reject: XCircle, deactivate: Power, reopen: RotateCcw };
const successText: Record<LifecycleAction, string> = { submit: "Đã gửi bộ đề đi duyệt.", approve: "Đã duyệt bộ đề.", reject: "Đã từ chối bộ đề.", deactivate: "Đã ngừng sử dụng bộ đề.", reopen: "Đã mở lại bộ đề thành bản nháp." };
const questionChangeLabel: Record<string, string> = {
  "question.promptText": "Nội dung câu hỏi", "question.authoringData": "Nội dung theo dạng câu",
  "question.imageUrl": "Hình ảnh", "question.audioUrl": "Âm thanh", "question.maxPoints": "Điểm tối đa",
  answerKeys: "Đáp án", prompts: "Câu dẫn", hostStimulus: "Học liệu chính", stimuli: "Học liệu kèm theo",
  scoringRule: "Quy tắc chấm", rubric: "Rubric", outcomes: "Chuẩn đầu ra",
};

function displayChange(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

export default function ExamLifecycleBar({ examFormId, status, approvedRevisionNo, role, onChanged, toolbar = false, leadingContent, children, extraActions, actionsDisabled = false }: {
  examFormId: number; status: ExamStatus; approvedRevisionNo?: number | null; role: Role;
  onChanged: (next: { status: ExamStatus; approvedRevisionNo: number | null }, message: string) => void;
  toolbar?: boolean; leadingContent?: ReactNode; children?: ReactNode; extraActions?: ReactNode; actionsDisabled?: boolean;
}) {
  const [busy, setBusy] = useState<LifecycleAction | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"approve" | "reject" | "deactivate" | "history" | null>(null);
  const [review, setReview] = useState<{ revisionNo: number; questionChanges?: ExamQuestionChange[] } | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reason, setReason] = useState("");
  const actions = allowedActions(status, role);

  async function run(action: LifecycleAction, text?: string) {
    setBusy(action); setError("");
    try {
      const result = await runLifecycleAction(examFormId, action, text, action === "approve" ? review?.revisionNo : undefined);
      setDialog(null); setReason("");
      onChanged({ status: result.status, approvedRevisionNo: result.approvedRevisionNo }, successText[action]);
    } catch (cause) { setError(errorText(cause, lifecycleErrors)); }
    finally { setBusy(null); }
  }

  function start(action: LifecycleAction) {
    setError("");
    if (action === "approve") { void openReview(); }
    else if (action === "reject") { setReason(""); setDialog("reject"); }
    else if (action === "deactivate") setDialog("deactivate");
    else void run(action);
  }

  async function openReview() {
    setDialog("approve");
    setReview(null);
    setLoadingReview(true);
    try {
      const versions = await fetchVersions(examFormId);
      const submitted = versions.find((version) => version.status === "SUBMITTED");
      if (!submitted) throw new Error("Bộ đề hiện không có phiên bản chờ duyệt.");
      setReview(await fetchVersion(examFormId, submitted.revisionNo));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoadingReview(false);
    }
  }

  return <>
    <div className={`${styles.bar} ${toolbar ? styles.toolbar : ""}`} aria-label="Trạng thái duyệt bộ đề">
      {leadingContent}
      <ExamStatusBadge status={status} approvedRevisionNo={approvedRevisionNo} />
      {children}
      <div className={styles.barActions}>
        {extraActions}
        {actions.map((action) => { const Icon = icons[action]; return <button key={action} className={`${styles.btn} ${action === "approve" || action === "submit" ? styles.btnPrimary : ""} ${action === "reject" || action === "deactivate" ? styles.btnDanger : ""}`} disabled={busy !== null || actionsDisabled} onClick={() => start(action)}><Icon size={15} />{busy === action ? "Đang xử lý..." : actionMeta[action].label}</button>; })}
        <button className={styles.btn} onClick={() => setDialog("history")}><History size={15} />Lịch sử</button>
      </div>
      {isExamLocked(status) && <p className={styles.lockNote}><Lock size={13} style={{ verticalAlign: "-2px" }} /> {lockedMessage(status)}</p>}
      {error && !dialog && <p className={styles.error} role="alert" style={{ flexBasis: "100%", margin: 0 }}>{error}</p>}
    </div>

    {dialog === "approve" && <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }}><section className={`${styles.dialog} ${styles.dialogWide}`} role="dialog" aria-modal="true" aria-labelledby="approve-title">
      <div className={styles.dialogHead}><div><h3 id="approve-title">Duyệt bộ đề{review ? ` r${review.revisionNo}` : ""}</h3><p>Câu đã chỉnh từ Ngân hàng câu hỏi</p></div></div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {loadingReview && <p className={styles.note}>Đang tải bản gửi duyệt…</p>}
      {review && (review.questionChanges?.length ? <ul className={styles.timeline}>
        {review.questionChanges.map((item) => <li key={item.itemId}>
          <details>
            <summary>Phần {item.partNo} · {item.sectionCode} · Câu {item.itemNo}{item.sourceQuestionBankId != null ? ` · Từ câu #${item.sourceQuestionBankId}` : " · Câu cũ"}</summary>
            <p>{item.saveAsNewQuestion ? "Sẽ lưu thành câu mới trong kho khi duyệt." : "Chỉ áp dụng trong đề này."}</p>
            {Object.entries(item.changes).map(([field, change]) => <div key={field}>
              <strong>{questionChangeLabel[field] ?? field}</strong>
              <div className={styles.questionComparison}>
                <div><small>Gốc lúc thêm vào đề</small><pre>{displayChange(change.before)}</pre></div>
                <div><small>Bản gửi duyệt</small><pre>{displayChange(change.after)}</pre></div>
              </div>
            </div>)}
          </details>
        </li>)}
      </ul> : <p className={styles.note}>Không có câu lấy từ kho được ghi nhận là đã chỉnh trong bản này.</p>)}
      <div className={styles.dialogFoot}>
        <button className={styles.btn} onClick={() => setDialog(null)} disabled={busy !== null}>Đóng</button>
        <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy !== null || loadingReview || !review} onClick={() => void run("approve")}>{busy ? "Đang duyệt…" : "Duyệt bộ đề"}</button>
      </div>
    </section></div></Portal>}

    {dialog === "reject" && <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="reject-title">
      <div className={styles.dialogHead}><div><h3 id="reject-title">Từ chối bộ đề</h3><p>Người soạn đề sẽ thấy lý do này và có thể mở lại để chỉnh sửa.</p></div></div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <label className={styles.field}>Lý do từ chối<textarea autoFocus value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Ví dụ: Câu 5 thiếu đáp án chấp nhận" /><span className={styles.counter}>{reason.trim().length}/1000</span></label>
      <div className={styles.dialogFoot}><button className={styles.btn} onClick={() => setDialog(null)} disabled={busy !== null}>Hủy</button><button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy !== null || reason.trim().length === 0} onClick={() => void run("reject", reason.trim())}>{busy ? "Đang xử lý..." : "Từ chối bộ đề"}</button></div>
    </section></div></Portal>}

    {dialog === "deactivate" && <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="deactivate-title">
      <div className={styles.dialogHead}><div><h3 id="deactivate-title">Ngừng sử dụng bộ đề?</h3><p>Hệ thống ngoài sẽ không còn nhận được bộ đề này qua API. Lịch sử phiên bản và lịch sử cấp đề vẫn được giữ lại.</p></div></div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.dialogFoot}><button className={styles.btn} onClick={() => setDialog(null)} disabled={busy !== null}>Hủy</button><button className={`${styles.btn} ${styles.btnDanger}`} disabled={busy !== null} onClick={() => void run("deactivate")}>{busy ? "Đang xử lý..." : "Ngừng sử dụng"}</button></div>
    </section></div></Portal>}

    {dialog === "history" && <ExamHistoryDialog examFormId={examFormId} onClose={() => setDialog(null)} />}
  </>;
}
