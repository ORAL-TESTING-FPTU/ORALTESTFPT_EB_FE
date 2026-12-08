"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, FileJson, FileText, Loader2 } from "lucide-react";
import { downloadExam, type ExportFormat, type ExportResult, type ExportSource } from "@/lib/exam-export";
import type { ExamStatus, Role } from "@/lib/exam-lifecycle";
import Portal from "./Portal";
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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const hasApproved = typeof approvedRevisionNo === "number" && approvedRevisionNo > 0;

  // The popover is rendered under <body> (table wrappers clip overflow), so place it next to the button by hand.
  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current, popover = popoverRef.current;
    if (!button || !popover) return;
    const anchor = button.getBoundingClientRect();
    const width = popover.offsetWidth, height = popover.offsetHeight, margin = 8;
    const left = Math.min(Math.max(margin, anchor.right - width), window.innerWidth - width - margin);
    const below = anchor.bottom + margin;
    const top = below + height <= window.innerHeight - margin ? below : Math.max(margin, anchor.top - height - margin);
    setPosition({ top, left });
  }, [open, result, error, source, answers]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (event: MouseEvent) => { const target = event.target as Node; if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown); window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close); window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); };
  }, [open]);

  function toggle() { setPosition(null); setOpen((value) => !value); }

  async function run() {
    setBusy(true); setError(""); setResult(null);
    try { setResult(await downloadExam(examFormId, { format, source: source === "approved" && !hasApproved ? "working" : source, includeAnswers: role === "ADMIN" && answers, fallbackName: formNo.replace(/[^A-Za-z0-9._-]+/g, "-") })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không xuất được bộ đề."); }
    finally { setBusy(false); }
  }

  return <span className={styles.popoverRoot} ref={rootRef}>
    {compact
      ? <button ref={buttonRef} type="button" className={styles.iconBtn} aria-haspopup="dialog" aria-expanded={open} aria-label={`Xuất bộ đề ${formNo}`} title="Xuất JSON / PDF" onClick={toggle}><Download size={15} /></button>
      : <button ref={buttonRef} type="button" className={styles.btn} aria-haspopup="dialog" aria-expanded={open} onClick={toggle}><Download size={15} />Xuất</button>}
    {open && <Portal><div ref={popoverRef} className={`${styles.popover} ${styles.popoverFixed}`} style={position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: "hidden" }} role="dialog" aria-label="Xuất bộ đề">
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
    </div></Portal>}
  </span>;
}
