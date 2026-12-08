"use client";

import { useEffect, useState } from "react";
import { Copy, X } from "lucide-react";
import { copyText, errorText, formatDateTime } from "@/lib/api-code";
import { fetchStatusHistory, fetchVersions, statusLabel, type HistoryEntry, type VersionInfo } from "@/lib/exam-lifecycle";
import ExamStatusBadge from "./ExamStatusBadge";
import Portal from "./Portal";
import styles from "./exam.module.css";

const actionLabel: Record<string, string> = { submit: "Gửi duyệt", approve: "Duyệt", reject: "Từ chối", deactivate: "Ngừng sử dụng", reopen: "Mở lại", edit: "Chỉnh sửa nội dung", import: "Nhập từ JSON", create: "Tạo bộ đề" };

export default function ExamHistoryDialog({ examFormId, onClose }: { examFormId: number; onClose: () => void }) {
  const [tab, setTab] = useState<"history" | "versions">("history");
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [versions, setVersions] = useState<VersionInfo[] | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([fetchStatusHistory(examFormId), fetchVersions(examFormId)])
      .then(([h, v]) => { if (alive) { setHistory(h); setVersions(v); } })
      .catch((cause: unknown) => { if (alive) setError(errorText(cause)); });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { alive = false; window.removeEventListener("keydown", onKey); };
  }, [examFormId, onClose]);

  async function copy(value: string) { if (await copyText(value)) { setCopied(value); window.setTimeout(() => setCopied(""), 1500); } }

  return <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`${styles.dialog} ${styles.dialogWide}`} role="dialog" aria-modal="true" aria-labelledby="exam-history-title">
      <div className={styles.dialogHead}><div><h3 id="exam-history-title">Lịch sử duyệt bộ đề</h3><p>Mọi lần gửi duyệt, duyệt, từ chối và chỉnh sửa đều được lưu lại.</p></div><button className={styles.iconBtn} onClick={onClose} aria-label="Đóng"><X size={16} /></button></div>
      <div className={styles.tabs} role="tablist">
        <button role="tab" aria-selected={tab === "history"} className={`${styles.tab} ${tab === "history" ? styles.tabActive : ""}`} onClick={() => setTab("history")}>Trạng thái</button>
        <button role="tab" aria-selected={tab === "versions"} className={`${styles.tab} ${tab === "versions" ? styles.tabActive : ""}`} onClick={() => setTab("versions")}>Phiên bản</button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {!error && !history && <p className={styles.note}>Đang tải lịch sử...</p>}
      {tab === "history" && history && (history.length === 0 ? <p className={styles.note}>Chưa có thay đổi trạng thái nào.</p> : <ul className={styles.timeline}>
        {history.map((entry) => <li key={entry.id}>
          <b>{actionLabel[entry.action] ?? entry.action}</b> · {statusLabel[entry.fromStatus] ?? entry.fromStatus} → {statusLabel[entry.toStatus] ?? entry.toStatus}{entry.revisionNo ? ` · phiên bản r${entry.revisionNo}` : ""}
          <small>{entry.actor ? `${entry.actor.fullName} (${entry.actor.email})` : "Hệ thống"} · {formatDateTime(entry.createdAt)}</small>
          {entry.reason && <div className={styles.reason}>Lý do: {entry.reason}</div>}
        </li>)}
      </ul>)}
      {tab === "versions" && versions && (versions.length === 0 ? <p className={styles.note}>Chưa có phiên bản nào được gửi duyệt. Phiên bản được đóng băng khi gửi duyệt.</p> : <ul className={styles.timeline}>
        {versions.map((version) => <li key={version.revisionNo}>
          <b>r{version.revisionNo}</b> <ExamStatusBadge status={version.status} showHint={false} /> {version.isApproved && <span className={`${styles.badge} ${styles.info}`}>Đang cấp cho client</span>}
          <small>Gửi: {version.submittedBy?.fullName ?? "—"} · {formatDateTime(version.submittedAt)}{version.reviewedAt ? ` · Xử lý: ${version.reviewedBy?.fullName ?? "—"} · ${formatDateTime(version.reviewedAt)}` : ""}</small>
          <small>Checksum <span className={styles.mono}>{version.checksum.slice(0, 12)}</span> <button className={styles.copy} onClick={() => void copy(version.checksum)}><Copy size={12} />{copied === version.checksum ? "Đã sao chép" : "Sao chép đầy đủ"}</button></small>
          {version.rejectReason && <div className={styles.reason}>Lý do từ chối: {version.rejectReason}</div>}
        </li>)}
      </ul>)}
    </section>
  </div></Portal>;
}
