"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Copy, FileJson, FileText, Info, RotateCcw, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { copyText, errorText, formatDateTime } from "@/lib/api-code";
import { emptyFilters, errorExplanation, listUsage, rangeError, type UsageFilters, type UsageRow } from "@/lib/exam-usage";
import Portal from "@/components/exam/Portal";
import styles from "@/components/exam/exam.module.css";

const formatOptions = [{ value: "", label: "Mọi định dạng" }, { value: "JSON_EXPORT", label: "JSON" }, { value: "PDF_EXPORT", label: "PDF" }];
const outcomeOptions = [{ value: "", label: "Mọi kết quả" }, { value: "SUCCESS", label: "Thành công" }, { value: "FAILURE", label: "Thất bại" }];

export default function UsageClient() {
  const [filters, setFilters] = useState<UsageFilters>(emptyFilters);
  const [applied, setApplied] = useState<UsageFilters>(emptyFilters);
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<UsageRow | null>(null);
  const [copied, setCopied] = useState("");
  const filterError = rangeError(filters);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await listUsage(applied, page); setRows(result.data); setTotal(result.pagination.total); setTotalPages(Math.max(result.pagination.totalPages, 1)); }
    catch (cause) { setError(errorText(cause)); }
    finally { setLoading(false); }
  }, [applied, page]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const set = (key: keyof UsageFilters) => (value: string) => setFilters((current) => ({ ...current, [key]: value }));
  function apply() { if (filterError) return; setPage(1); setApplied(filters); }
  function reset() { setFilters(emptyFilters); setApplied(emptyFilters); setPage(1); }
  async function copy(value: string) { if (await copyText(value)) { setCopied(value); window.setTimeout(() => setCopied(""), 1500); } }

  const success = rows.filter((row) => row.outcome === "SUCCESS").length;
  const pdf = rows.filter((row) => row.format === "PDF_EXPORT").length;

  return <WorkspacePageFrame active="usage" title="Lịch sử cấp đề" requireAdmin>{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />TÍCH HỢP <span className="eyebrow-separator">/</span> LỊCH SỬ CẤP ĐỀ</div><h1>Lịch sử cấp đề</h1><p>Mỗi lần hệ thống bên ngoài gọi API lấy bộ đề đều được ghi lại: client nào, bộ đề và phiên bản nào, kết quả ra sao.</p></div></div>
    <p className={styles.note}><Info size={14} style={{ verticalAlign: "-2px" }} /> Đây là lịch sử <b>lượt gọi API</b>. Nó không chứng minh bộ đề đã thực sự được dùng để tổ chức kỳ thi; việc đó cần client xác nhận riêng.</p>
    {error && <div className="api-error" role="alert">{error}</div>}

    <section className="stats-grid" aria-label="Thống kê">
      <article className="stat-card"><div className="stat-top"><span>Tổng lượt (theo bộ lọc)</span><span className="stat-icon violet"><Activity size={17} /></span></div><div className="stat-value">{total}</div></article>
      <article className="stat-card"><div className="stat-top"><span>Thành công · trang này</span><span className="stat-icon mint"><FileJson size={17} /></span></div><div className="stat-value">{success}<span className="stat-unit">/{rows.length}</span></div></article>
      <article className="stat-card"><div className="stat-top"><span>PDF · trang này</span><span className="stat-icon blue"><FileText size={17} /></span></div><div className="stat-value">{pdf}<span className="stat-unit">/{rows.length}</span></div></article>
    </section>

    <section className="question-panel management-panel">
      <form className={styles.row} style={{ padding: "14px 18px", alignItems: "flex-end" }} onSubmit={(event) => { event.preventDefault(); apply(); }}>
        <label className={styles.field} style={{ margin: 0 }}>Client<input value={filters.clientCode} onChange={(event) => set("clientCode")(event.target.value)} placeholder="Mã client" /></label>
        <label className={styles.field} style={{ margin: 0 }}>Mã môn<input value={filters.courseCode} onChange={(event) => set("courseCode")(event.target.value)} placeholder="PEN401" /></label>
        <label className={styles.field} style={{ margin: 0 }}>Mã đề<input value={filters.formNo} onChange={(event) => set("formNo")(event.target.value)} placeholder="Form 01" /></label>
        <DropdownSelect value={filters.format} options={formatOptions} onChange={set("format")} ariaLabel="Định dạng" />
        <DropdownSelect value={filters.outcome} options={outcomeOptions} onChange={set("outcome")} ariaLabel="Kết quả" />
        <label className={styles.field} style={{ margin: 0 }}>Từ ngày<input type="date" value={filters.from} onChange={(event) => set("from")(event.target.value)} /></label>
        <label className={styles.field} style={{ margin: 0 }}>Đến ngày<input type="date" value={filters.to} onChange={(event) => set("to")(event.target.value)} /></label>
        <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={Boolean(filterError)}>Lọc</button>
        <button type="button" className={styles.btn} onClick={reset}><RotateCcw size={14} />Đặt lại</button>
      </form>
      {filterError && <p className={styles.error} style={{ margin: "0 18px 12px" }} role="alert">{filterError}</p>}
      <div className="table-scroll"><table className="mobile-card-table management-table"><thead><tr><th>THỜI GIAN</th><th>CLIENT</th><th>BỘ ĐỀ</th><th>ĐỊNH DẠNG</th><th>KẾT QUẢ</th><th>MATCHING KEY</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.id} onClick={() => setSelected(row)} style={{ cursor: "pointer" }}>
          <td data-label="Thời gian">{formatDateTime(row.createdAt)}</td>
          <td data-label="Client"><b>{row.clientCode}</b>{row.tokenPrefix && <small className={styles.hint}>{row.tokenPrefix}…</small>}</td>
          <td data-label="Bộ đề">{row.courseCode} · {row.formNo}{row.revisionNo ? <small className={styles.hint}>r{row.revisionNo}</small> : null}</td>
          <td data-label="Định dạng">{row.format === "PDF_EXPORT" ? "PDF" : "JSON"}</td>
          <td data-label="Kết quả"><span className={`${styles.badge} ${row.outcome === "SUCCESS" ? styles.ok : styles.fail}`}>{row.outcome === "SUCCESS" ? "Thành công" : "Thất bại"} · {row.httpStatus}</span>{row.errorCode && <small className={styles.hint}>{row.errorCode}</small>}</td>
          <td data-label="Matching key"><span className={styles.mono}>{row.matchingKey ?? "—"}</span></td>
        </tr>)}
        {!loading && rows.length === 0 && <tr><td colSpan={6}><div className="empty-state"><Activity size={20} /><b>Chưa có lượt cấp đề nào</b><span>Lượt gọi của client sẽ xuất hiện ở đây.</span></div></td></tr>}
        {loading && <tr><td colSpan={6}><div className="empty-state">Đang tải lịch sử...</div></td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Trang <b>{page}</b>/<b>{totalPages}</b> · <b>{total}</b> lượt</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={15} /></button><button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></div>
    </section>

    {selected && <Portal><aside className={styles.drawer} aria-label="Chi tiết lượt cấp đề">
      <div className={styles.dialogHead}><div><h3>Lượt #{selected.id}</h3><p>{formatDateTime(selected.createdAt)}</p></div><button className={styles.iconBtn} onClick={() => setSelected(null)} aria-label="Đóng"><X size={16} /></button></div>
      {selected.errorCode && <p className={styles.error}>{selected.errorCode}: {errorExplanation[selected.errorCode] ?? "Lượt gọi thất bại."}</p>}
      <dl className={styles.kv}>
        <dt>Client</dt><dd>{selected.clientCode}{selected.clientId === null ? " (đã xóa)" : ""}</dd>
        <dt>Bộ đề</dt><dd>{selected.courseCode} · {selected.formNo}</dd>
        <dt>Phiên bản</dt><dd>{selected.revisionNo ? `r${selected.revisionNo}` : "—"}</dd>
        <dt>Định dạng</dt><dd>{selected.format === "PDF_EXPORT" ? "PDF" : "JSON"}</dd>
        <dt>Kết quả</dt><dd>{selected.outcome === "SUCCESS" ? "Thành công" : "Thất bại"} (HTTP {selected.httpStatus})</dd>
        <dt>Kèm đáp án</dt><dd>{selected.includesAnswers ? "Có" : "Không"}</dd>
        <dt>Matching key</dt><dd className={styles.mono}>{selected.matchingKey ?? "—"}</dd>
        <dt>Token</dt><dd className={styles.mono}>{selected.tokenPrefix ? `${selected.tokenPrefix}…` : "—"}</dd>
        <dt>Checksum</dt><dd>{selected.checksum ? <><span className={styles.mono}>{selected.checksum.slice(0, 12)}</span> <button className={styles.copy} onClick={() => void copy(selected.checksum!)}><Copy size={12} />{copied === selected.checksum ? "Đã sao chép" : "Sao chép"}</button></> : "—"}</dd>
        <dt>Request ID</dt><dd><span className={styles.mono}>{selected.requestId}</span> <button className={styles.copy} onClick={() => void copy(selected.requestId)}><Copy size={12} />{copied === selected.requestId ? "Đã sao chép" : "Sao chép"}</button></dd>
      </dl>
    </aside></Portal>}
  </div>}</WorkspacePageFrame>;
}
