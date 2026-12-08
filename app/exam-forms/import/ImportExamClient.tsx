"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Copy, FileJson, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { copyText } from "@/lib/api-code";
import { issueGroup, issueText, MAX_IMPORT_BYTES, previewImport, runImport, warningText, type ImportIssue, type ImportResult, type PreviewResult } from "@/lib/exam-import";
import styles from "@/components/exam/exam.module.css";

type Picked = { name: string; size: number; text: string };

function group(issues: ImportIssue[]) {
  const map = new Map<string, ImportIssue[]>();
  for (const issue of issues) { const key = issueGroup(issue.path); map.set(key, [...(map.get(key) ?? []), issue]); }
  return [...map.entries()];
}

export default function ImportExamClient() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [file, setFile] = useState<Picked | null>(null);
  const [formNo, setFormNo] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importIssues, setImportIssues] = useState<ImportIssue[] | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const issues = useMemo(() => importIssues ?? preview?.issues ?? [], [importIssues, preview]);
  const duplicateFormNo = issues.some((issue) => issue.code === "DUPLICATE_FORM_NO");

  const runPreview = useCallback(async (picked: Picked, override: string) => {
    setBusy(true); setError(""); setImportIssues(null);
    try { setPreview(await previewImport(picked.text, { formNo: override.trim(), sourceName: picked.name })); setStep(2); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không xem trước được file."); }
    finally { setBusy(false); }
  }, []);

  async function pick(candidate: File | undefined) {
    if (!candidate) return;
    setError(""); setPreview(null); setResult(null); setImportIssues(null); setFormNo("");
    if (candidate.size > MAX_IMPORT_BYTES) { setFile(null); setError("File vượt quá 1 MB. Hãy chọn file xuất từ hệ thống."); return; }
    const text = await candidate.text();
    try { JSON.parse(text); } catch { setFile(null); setError("File không phải JSON hợp lệ."); return; }
    const picked = { name: candidate.name, size: candidate.size, text };
    setFile(picked);
    await runPreview(picked, "");
  }

  function onDrop(event: DragEvent) { event.preventDefault(); setDragging(false); void pick(event.dataTransfer.files[0]); }

  async function confirm() {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const outcome = await runImport(file.text, { formNo: formNo.trim(), sourceName: file.name });
      if (outcome.ok) setResult(outcome.result);
      else { setImportIssues(outcome.issues); setStep(2); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không nhập được bộ đề."); }
    finally { setBusy(false); }
  }

  function reset() { setStep(1); setFile(null); setPreview(null); setResult(null); setImportIssues(null); setError(""); setFormNo(""); if (inputRef.current) inputRef.current.value = ""; }

  async function copyIssues() {
    const text = issues.map((issue) => `${issue.path || "(chung)"} [${issue.code}] ${issue.message}`).join("\n");
    if (await copyText(text)) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
  }

  const shownWarnings = preview?.warnings ?? [];
  const groups = useMemo(() => group(issues), [issues]);
  const valid = Boolean(preview?.valid) && importIssues === null;

  return <WorkspacePageFrame active="exams" title="Nhập bộ đề từ JSON">{() => <div className="content-wrap">
    <div className="page-heading">
      <div><div className="eyebrow"><span className="eyebrow-dot" />BỘ ĐỀ THI <span className="eyebrow-separator">/</span> NHẬP JSON</div><h1>Nhập bộ đề từ file JSON</h1><p>Chọn file đã xuất từ hệ thống, xem trước lỗi theo từng trường rồi tạo bộ đề ở trạng thái nháp.</p></div>
      <div className="heading-actions"><Link className="secondary-button" href="/exam-forms"><ArrowLeft size={16} />Danh sách bộ đề</Link></div>
    </div>

    <ol className={styles.stepper} aria-label="Các bước">
      {["Chọn file", "Xem trước", "Xác nhận"].map((label, index) => { const n = index + 1; const done = result ? true : step > n; return <li key={label} className={`${styles.step} ${step === n && !result ? styles.stepOn : ""} ${done ? styles.stepDone : ""}`}>{done ? <CheckCircle2 size={15} /> : <b>{n}</b>}{label}</li>; })}
    </ol>

    {error && <div className="api-error" role="alert">{error}</div>}

    {step === 1 && <section className="question-panel" style={{ padding: 20 }}>
      <div className={`${styles.drop} ${dragging ? styles.dropOn : ""}`} role="button" tabIndex={0} onClick={() => inputRef.current?.click()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") inputRef.current?.click(); }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
        {busy ? <Loader2 size={28} className="spin" /> : <UploadCloud size={28} />}
        <b>{busy ? "Đang kiểm tra file..." : "Kéo thả file .json vào đây hoặc bấm để chọn"}</b>
        <span className={styles.hint}>Tối đa 1 MB. Id, trạng thái duyệt và token trong file đều bị bỏ qua; bộ đề luôn được tạo ở trạng thái nháp.</span>
        <input ref={inputRef} type="file" accept="application/json,.json" hidden onChange={(event) => void pick(event.target.files?.[0])} />
      </div>
    </section>}

    {step >= 2 && !result && preview && <section className="question-panel" style={{ padding: 20 }}>
      <div className={styles.row} style={{ marginBottom: 12 }}>
        <FileJson size={18} /><b>{file?.name}</b><span className={styles.hint}>{file ? `${(file.size / 1024).toFixed(1)} KB` : ""}</span><span className={styles.spacer} />
        <button className={styles.btn} onClick={reset}><RefreshCw size={14} />Chọn file khác</button>
      </div>

      <div className={styles.cards}>
        <div className={styles.card}><b>{preview.summary?.courseCode ?? "—"}</b><span>Môn học</span></div>
        <div className={styles.card}><b>{formNo.trim() || preview.summary?.formNo || "—"}</b><span>Mã bộ đề</span></div>
        <div className={styles.card}><b>{preview.summary?.parts ?? 0}</b><span>Phần thi</span></div>
        <div className={styles.card}><b>{preview.summary?.sections ?? 0}</b><span>Section</span></div>
        <div className={styles.card}><b>{preview.summary?.items ?? 0}</b><span>Câu hỏi</span></div>
        <div className={styles.card}><b>{preview.summary?.answerKeys ?? 0}</b><span>Đáp án sẽ nhập</span></div>
      </div>

      {preview.duplicates.length > 0 && <p className={styles.warn}><AlertTriangle size={14} style={{ verticalAlign: "-2px" }} /> Nội dung trùng với {preview.duplicates.map((d) => `${d.courseCode} / ${d.formNo} (${d.match === "approved" ? "bản đã duyệt" : "lần nhập trước"})`).join(", ")}. Vẫn có thể nhập, hệ thống sẽ tạo bản nháp mới.</p>}
      {(onlyErrors ? [] : shownWarnings).map((warning, index) => <p key={`${warning.code}-${index}`} className={styles.warn}><b>{warning.code}</b> · {warningText[warning.code] ?? warning.message}</p>)}

      {issues.length === 0 ? <p className={styles.note}><CheckCircle2 size={14} style={{ verticalAlign: "-2px" }} /> File hợp lệ, không có lỗi.</p> : <>
        <div className={styles.row} style={{ marginBottom: 10 }}>
          <b>{issues.length} lỗi cần sửa</b><span className={styles.spacer} />
          <label className={styles.check} style={{ margin: 0 }}><input type="checkbox" checked={onlyErrors} onChange={(event) => setOnlyErrors(event.target.checked)} />Chỉ hiện lỗi</label>
          <button className={styles.btn} onClick={() => void copyIssues()}><Copy size={14} />{copied ? "Đã sao chép" : "Sao chép tất cả"}</button>
        </div>
        {importIssues && <p className={styles.error}>Máy chủ từ chối khi nhập: dưới đây là danh sách lỗi.</p>}
        {groups.map(([name, list]) => <div key={name} className={styles.issueGroup}><h4>{name} · {list.length}</h4>{list.map((issue, index) => <div key={`${issue.path}-${index}`} className={`${styles.issue} ${styles.issueError}`}>{issue.path && <code className={styles.mono}>{issue.path}</code>}<b>{issue.code}</b> · {issueText[issue.code] ?? ""} <span className={styles.hint} style={{ display: "inline" }}>{issue.message}</span></div>)}</div>)}
      </>}

      {duplicateFormNo && <div className={styles.row} style={{ margin: "14px 0" }}>
        <label className={styles.field} style={{ margin: 0, flex: "1 1 220px" }}>Mã bộ đề mới<input value={formNo} maxLength={50} onChange={(event) => setFormNo(event.target.value)} placeholder="Ví dụ: Form 02" /></label>
        <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || !formNo.trim() || !file} onClick={() => file && void runPreview(file, formNo)}>{busy ? "Đang kiểm tra..." : "Kiểm tra lại"}</button>
      </div>}

      <div className={styles.dialogFoot}>
        <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={!valid || busy} onClick={() => setStep(3)}>Tiếp tục</button>
      </div>
    </section>}

    {step === 3 && !result && preview && <section className="question-panel" style={{ padding: 20 }}>
      <h2 style={{ marginTop: 0 }}>Xác nhận nhập bộ đề</h2>
      <p className={styles.note}>Bộ đề <b>{preview.summary.courseCode} / {formNo.trim() || preview.summary.formNo}</b> sẽ được tạo ở trạng thái <b>Nháp</b>. Hệ thống không tự duyệt, và mọi id, trạng thái hay token trong file đều bị bỏ qua. Bạn cần gửi duyệt sau khi kiểm tra lại nội dung.</p>
      <div className={styles.dialogFoot}><button className={styles.btn} disabled={busy} onClick={() => setStep(2)}>Quay lại</button><button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={() => void confirm()}>{busy ? "Đang nhập..." : "Nhập thành bản nháp"}</button></div>
    </section>}

    {result && <section className="question-panel" style={{ padding: 20 }}>
      <h2 style={{ marginTop: 0 }}><CheckCircle2 size={20} style={{ verticalAlign: "-3px", color: "#047857" }} /> Đã nhập bộ đề {result.formNo}</h2>
      <p className={styles.note}>{result.summary.parts} phần · {result.summary.sections} section · {result.summary.items} câu hỏi{result.summary.answerKeys ? ` · ${result.summary.answerKeys} đáp án` : ""}. Trạng thái: Nháp.</p>
      {result.warnings.map((warning, index) => <p key={index} className={styles.warn}>{warningText[warning.code] ?? warning.message}</p>)}
      <div className={styles.dialogFoot}><button className={styles.btn} onClick={reset}>Nhập file khác</button><Link className={`${styles.btn} ${styles.btnPrimary}`} href="/exam-forms">Về danh sách</Link><Link className={`${styles.btn} ${styles.btnPrimary}`} href={`/exam-forms/${result.id}/configure`}>Mở trong trình soạn</Link></div>
    </section>}
  </div>}</WorkspacePageFrame>;
}
