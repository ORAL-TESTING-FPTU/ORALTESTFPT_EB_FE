"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Filter } from "@/lib/icons";
import { errorText, formatDateTime } from "@/lib/api-code";
import { listClientApiLogs, type ClientApiRequestLog } from "@/lib/exam-usage";

export default function ClientApiLogsTab() {
  const [filters, setFilters] = useState({ clientCode: "", method: "", route: "", requestId: "", statusCode: "", minDurationMs: "", maxDurationMs: "" });
  const [applied, setApplied] = useState(filters);
  const [rows, setRows] = useState<ClientApiRequestLog[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await listClientApiLogs(applied, page); setRows(result.data); setPages(Math.max(result.pagination.totalPages, 1)); setTotal(result.pagination.total); }
    catch (cause) { setError(errorText(cause)); }
    finally { setLoading(false); }
  }, [applied, page]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  return <section className="question-panel management-panel usage-panel">
    <form className="management-filter-row" onSubmit={(event) => { event.preventDefault(); setPage(1); setApplied(filters); }}>
      <label>Client<input value={filters.clientCode} onChange={(event) => setFilters({ ...filters, clientCode: event.target.value })} placeholder="Mã client" /></label>
      <label>Method<input value={filters.method} onChange={(event) => setFilters({ ...filters, method: event.target.value })} placeholder="GET, POST…" /></label>
      <label>Route<input value={filters.route} onChange={(event) => setFilters({ ...filters, route: event.target.value })} placeholder="/exam-forms" /></label>
      <label>Request ID<input value={filters.requestId} onChange={(event) => setFilters({ ...filters, requestId: event.target.value })} placeholder="Request ID" /></label>
      <label>HTTP status<input inputMode="numeric" value={filters.statusCode} onChange={(event) => setFilters({ ...filters, statusCode: event.target.value.replace(/\D/g, "").slice(0, 3) })} placeholder="200, 403…" /></label>
      <label>Latency từ (ms)<input inputMode="numeric" value={filters.minDurationMs} onChange={(event) => setFilters({ ...filters, minDurationMs: event.target.value.replace(/\D/g, "") })} placeholder="0" /></label>
      <label>Đến (ms)<input inputMode="numeric" value={filters.maxDurationMs} onChange={(event) => setFilters({ ...filters, maxDurationMs: event.target.value.replace(/\D/g, "") })} placeholder="1000" /></label>
      <button className="primary-button"><Filter size={14} /> Lọc</button>
    </form>
    {error && <div className="api-error" role="alert">{error}</div>}
    <div className="table-scroll"><table className="mobile-card-table management-table"><thead><tr><th>Thời gian</th><th>Client</th><th>Method</th><th>Route</th><th>Status</th><th>Latency</th><th>Request ID</th></tr></thead><tbody>
      {rows.map((row) => <tr key={row.id}><td data-label="Thời gian">{formatDateTime(row.createdAt)}</td><td data-label="Client">{row.clientCode ?? "Không xác thực"}</td><td data-label="Method"><b>{row.method}</b></td><td data-label="Route"><code>{row.route}</code></td><td data-label="Status"><span className={`status-pill ${row.statusCode < 400 ? "status-active" : "status-inactive"}`}>{row.statusCode}</span></td><td data-label="Latency">{row.durationMs} ms</td><td data-label="Request ID"><code>{row.requestId}</code></td></tr>)}
      {!loading && rows.length === 0 && <tr><td colSpan={7}><div className="empty-state"><b>Chưa có request log</b><span>Metadata API được giữ tối đa 90 ngày.</span></div></td></tr>}
      {loading && <tr><td colSpan={7}><div className="empty-state">Đang tải log API…</div></td></tr>}
    </tbody></table></div>
    <div className="table-footer"><span>Trang <b>{page}/{pages}</b> · <b>{total}</b> request · lưu tối đa 90 ngày</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Trang trước"><ChevronLeft size={15} /></button><button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></div>
  </section>;
}
