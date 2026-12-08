"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileJson, FileText, Loader2 } from "lucide-react";
import { downloadExam, type ExportFormat, type ExportResult, type ExportSource } from "@/lib/exam-export";
import type { ExamStatus, Role } from "@/lib/exam-lifecycle";
import styles from "./exam.module.css";

export default function ExamExportMenu({ examFormId, formNo, role, approvedRevisionNo, compact = false }: {
  examFormId: number; formNo: string; role: Role; status?: ExamStatus; approvedRevisionNo?: number | null; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [source, setSource] = useState<ExportSource>("working");
  const [answers, setAnswers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ExportResult | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const hasApproved = typeof approvedRevisionNo === "number" && approvedRevisionNo > 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown); window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);

  async function run() {
    setBusy(true); setError(""); setResult(null);
    try { setResult(await downloadExam(examFormId, { format, source: source === "approved" && !hasApproved ? "working" : source, includeAnswers: role === "ADMIN" && answers, fallbackName: formNo.replace(/[^A-Za-z0-9._-]+/g, "-") })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không xuất được bộ đề."); }
    finally { setBusy(false); }
  }

  return <span className={styles.popoverRoot} ref={rootRef}>
    {compact
      ? <button type="button" className={styles.iconBtn} aria-haspopup="dialog" aria-expanded={open} aria-label={`Xuất bộ đề ${formNo}`} title="Xuất JSON / PDF" onClick={() => setOpen((value) => !value)}><Download size={15} /></button>
      : <button type="button" className={styles.btn} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Download size={15} />Xuất</button>}
    {open && <div className={styles.popover} role="dialog" aria-label="Xuất bộ đề">
      <h4>Xuất bộ đề {formNo}</h4>
      <div className={styles.segment} role="group" aria-label="Định dạng">
        <button type="button" className={format === "pdf" ? styles.segmentOn : ""} onClick={() => setFormat("pdf")}><FileText size={14} style={{ verticalAlign: "-2px" }} /> PDF</button>
        <button type="button" className={format === "json" ? styles.segmentOn : ""} onClick={() => setFormat("json")}><FileJson size={14} style={{ verticalAlign: "-2px" }} /> JSON</button>
      </div>
      <div className={styles.segment} role="group" aria-label="Nguồn">
        <button type="button" className={source === "working" ? styles.segmentOn : ""} onClick={() => setSource("working")}>Bản đang soạn</button>
        <button type="button" className={source === "approved" ? styles.segmentOn : ""} disabled={!hasApproved} title={hasApproved ? undefined : "Chưa có bản đã duyệt"} onClick={() => setSource("approved")}>Bản đã duyệt{hasApproved ? ` r${approvedRevisionNo}` : ""}</button>
      </div>
      {!hasApproved && <p className={styles.hint} style={{ marginTop: -4, marginBottom: 10 }}>Chưa có bản đã duyệt nên chỉ xuất được bản đang soạn.</p>}
      {role === "ADMIN" && <label className={styles.check}><input type="checkbox" checked={answers} onChange={(event) => setAnswers(event.target.checked)} /><span>Kèm đáp án và thang điểm<small className={styles.hint}>File chứa đáp án, không chia sẻ cho thí sinh hay hệ thống ngoài.</small></span></label>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {result && <p className={styles.note}>Đã tải <b>{result.filename}</b>{result.revisionNo ? ` · r${result.revisionNo}` : ""}{result.checksum ? <> · checksum <span className={styles.mono}>{result.checksum.slice(0, 12)}</span></> : null}</p>}
      <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={() => void run()}>{busy ? <><Loader2 size={15} className="spin" /> Đang tạo file...</> : <><Download size={15} />Tải xuống</>}</button>
    </div>}
  </span>;
}
