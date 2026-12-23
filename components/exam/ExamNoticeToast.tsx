"use client";

import { useEffect } from "react";
import { CheckCircle2, LoaderCircle, X } from "@/lib/icons";
import Portal from "./Portal";
import styles from "./exam.module.css";

export default function ExamNoticeToast({ message, progress, onDismiss }: {
  message: string;
  progress?: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!message || progress) return;
    const timer = window.setTimeout(onDismiss, 6500);
    return () => window.clearTimeout(timer);
  }, [message, progress, onDismiss]);

  if (!message && !progress) return null;
  return <Portal>
    <div className={`toast ${styles.noticeToast}`}>
      {progress ? <LoaderCircle className="spin" size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
      <span role="status" className={styles.noticeToastMessage}>
        {progress ? <><strong>Đang chọn câu hỏi</strong><small>{progress}</small></> : message}
      </span>
      {!progress && <button type="button" onClick={onDismiss} aria-label="Đóng thông báo"><X size={16} aria-hidden="true" /></button>}
    </div>
  </Portal>;
}
