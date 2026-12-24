"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, History, Lock, Power, RotateCcw, Send, XCircle } from "@/lib/icons";
import { CodedApiError, errorText } from "@/lib/api-code";
import { actionMeta, allowedActions, isExamLocked, lockedMessage, lifecycleErrors, runLifecycleAction, type ExamStatus, type LifecycleAction, type Role } from "@/lib/exam-lifecycle";
import ExamHistoryDialog from "./ExamHistoryDialog";
import Portal from "./Portal";
import ExamStatusBadge from "./ExamStatusBadge";
import styles from "./exam.module.css";

const icons: Record<LifecycleAction, typeof Send> = { submit: Send, approve: CheckCircle2, reject: XCircle, deactivate: Power, reopen: RotateCcw };
const successText: Record<LifecycleAction, string> = { submit: "Đã gửi bộ đề đi duyệt.", approve: "Đã duyệt bộ đề.", reject: "Đã từ chối bộ đề.", deactivate: "Đã ngừng sử dụng bộ đề.", reopen: "Đã mở lại bộ đề thành bản nháp." };

function submissionIssueText(line: string) {
  const issue = line.replace(/^BR-[A-Z]+-\d+ · /u, "");
  const rubric = /^(.+) · Item (\d+): this Question Type requires a valid rubric snapshot before submit\.$/u.exec(issue);
  if (rubric) return `${rubric[1]} · Câu ${rubric[2]} thiếu rubric chấm điểm hợp lệ.`;
  const partPoints = /^(.+): Section points \(([^)]+)\) must equal Part raw points \(([^)]+)\)/u.exec(issue);
  if (partPoints) return `${partPoints[1]}: Tổng điểm các Section là ${partPoints[2]}, điểm thô của Part là ${partPoints[3]}. Hai giá trị phải bằng nhau.`;
  const testingTime = /^Form: configured (?:hard )?answer time( plus preparation)? \((\d+)s\) exceeds the testing budget \((\d+)s\)\.$/u.exec(issue);
  if (testingTime) return `Thời gian ${testingTime[1] ? "chuẩn bị và trả lời" : "trả lời"} là ${testingTime[2]} giây, vượt giới hạn ${testingTime[3]} giây.`;
  return issue;
}

export default function ExamLifecycleBar({ examFormId, status, approvedRevisionNo, role, onChanged, onPreflightError, toolbar = false, leadingContent, children, extraActions, actionsDisabled = false, templateReviewHref }: {
  examFormId: number; status: ExamStatus; approvedRevisionNo?: number | null; role: Role;
  onChanged: (next: { status: ExamStatus; approvedRevisionNo: number | null }, message: string) => void;
  onPreflightError?: (message: string) => void;
  toolbar?: boolean; leadingContent?: ReactNode; children?: ReactNode; extraActions?: ReactNode; actionsDisabled?: boolean;
  templateReviewHref?: string;
}) {
  const [busy, setBusy] = useState<LifecycleAction | null>(null);
  const [error, setError] = useState("");
  const [submissionIssues, setSubmissionIssues] = useState<string[]>([]);
  const [showTemplateReviewLink, setShowTemplateReviewLink] = useState(false);
  const [dialog, setDialog] = useState<"reject" | "deactivate" | "history" | null>(null);
  const [reason, setReason] = useState("");
  const actions = allowedActions(status, role);

  async function run(action: LifecycleAction, text?: string) {
    setBusy(action); setError(""); setSubmissionIssues([]); setShowTemplateReviewLink(false);
    try {
      const result = await runLifecycleAction(examFormId, action, text);
      setDialog(null); setReason("");
      onChanged({ status: result.status, approvedRevisionNo: result.approvedRevisionNo }, successText[action]);
    } catch (cause) {
      if (action === "submit" && cause instanceof CodedApiError && cause.code === "EXAM_PREFLIGHT_FAILED") {
        if (onPreflightError) {
          setSubmissionIssues([]);
          setShowTemplateReviewLink(false);
          onPreflightError(cause.message);
        } else {
          const issues = cause.message.split("\n").filter(Boolean);
          setSubmissionIssues(issues.map(submissionIssueText));
          setShowTemplateReviewLink(issues.some((issue) => /^BR-(?:SCR|TIM)-/u.test(issue)));
        }
      } else {
        setError(errorText(cause, lifecycleErrors));
      }
    }
    finally { setBusy(null); }
  }

  function start(action: LifecycleAction) {
    setError("");
    if (action === "reject") { setReason(""); setDialog("reject"); }
    else if (action === "deactivate") setDialog("deactivate");
    else void run(action);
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
      {submissionIssues.length > 0 && <div className={`${styles.error} ${styles.submissionIssues}`} role="alert">
        <strong>Chưa thể gửi duyệt · {submissionIssues.length} mục cần kiểm tra</strong>
        {showTemplateReviewLink && templateReviewHref && <div><Link href={templateReviewHref} className={styles.templateReviewLink}>Kiểm tra điểm và thời gian ở template</Link></div>}
        {submissionIssues.length > 0 && <details>
          <summary>Xem lỗi trong bộ đề</summary>
          <ul>{submissionIssues.map((issue, index) => <li key={`${index}-${issue}`}>{issue}</li>)}</ul>
        </details>}
      </div>}
    </div>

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
