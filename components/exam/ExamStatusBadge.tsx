"use client";

import { statusLabel, type ExamStatus } from "@/lib/exam-lifecycle";
import styles from "./exam.module.css";

const tone: Record<ExamStatus, string> = { DRAFT: styles.draft, SUBMITTED: styles.submitted, APPROVED: styles.approved, REJECTED: styles.rejected, INACTIVE: styles.inactive };

export default function ExamStatusBadge({ status, approvedRevisionNo, showHint = true }: { status: ExamStatus; approvedRevisionNo?: number | null; showHint?: boolean }) {
  const served = (status === "DRAFT" || status === "REJECTED" || status === "SUBMITTED") && approvedRevisionNo;
  return <span>
    <span className={`${styles.badge} ${tone[status] ?? styles.draft}`}>{statusLabel[status] ?? status}</span>
    {showHint && served ? <small className={styles.hint}>Bản đã duyệt r{approvedRevisionNo} vẫn được cấp cho client</small> : null}
  </span>;
}
