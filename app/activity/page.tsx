"use client";
import Portal from "@/components/exam/Portal";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, CalendarDays, ChevronLeft, ChevronRight, Clock3, Search, ShieldAlert, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import DatePicker from "@/components/DatePicker";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { ApiError, apiFetch } from "@/lib/api";

type ActivityEntry = { id: number; actorId: number | null; actorEmail: string | null; action: string; entityType: string | null; entityId: string | null; metadata: unknown; ipAddress: string | null; userAgent: string | null; createdAt: string; actor: { id: number; email: string; fullName: string; role: string } | null };
type ActivityList = { data: ActivityEntry[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
type ActivitySummary = { days: number; since: string; total: number; byAction: Record<string, number> };
const defaultActions = ["auth.login", "auth.login_failed", "auth.logout", "account.create", "account.update", "account.activate", "account.deactivate", "account.reset_password", "account.unlock", "setting.update", "setting.reset", "activity.purge"];

function messageFor(error: unknown) { return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API."; }
function labelAction(action: string) { return ({ "auth.login": "Đăng nhập", "auth.login_failed": "Đăng nhập thất bại", "auth.logout": "Đăng xuất", "account.create": "Tạo tài khoản", "account.update": "Cập nhật tài khoản", "account.activate": "Kích hoạt tài khoản", "account.deactivate": "Khóa tài khoản", "account.reset_password": "Đặt lại mật khẩu", "account.unlock": "Gỡ khóa đăng nhập", "setting.update": "Cập nhật cài đặt", "setting.reset": "Khôi phục cài đặt", "activity.purge": "Dọn nhật ký" } as Record<string, string>)[action] ?? action; }
function jsonText(value: unknown) { return value == null ? "—" : JSON.stringify(value, null, 2); }

export default function ActivityPage() {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [actions, setActions] = useState<string[]>(defaultActions);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [days, setDays] = useState("7");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<ActivityEntry | null>(null);
  const [purging, setPurging] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const loadEntries = useCallback(async (targetPage = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(targetPage), limit: "20" });
    if (appliedSearch) params.set("search", appliedSearch);
    if (action) params.set("action", action);
    if (from) params.set("from", new Date(`${from}T00:00:00.000Z`).toISOString());
    if (to) params.set("to", new Date(`${to}T23:59:59.999Z`).toISOString());
    try { const result = await apiFetch<ActivityList>(`/api/v1/activities?${params.toString()}`); setEntries(result.data); setPage(result.pagination.page); setTotal(result.pagination.total); setTotalPages(Math.max(result.pagination.totalPages, 1)); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setLoading(false); }
  }, [action, appliedSearch, from, page, to]);

  const loadSummary = useCallback(async (windowDays: string) => {
    try { setSummary(await apiFetch<ActivitySummary>(`/api/v1/activities/summary?days=${windowDays}`)); }
    catch (cause) { setError(messageFor(cause)); }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([apiFetch<{ data: string[] }>("/api/v1/activities/actions"), apiFetch<ActivitySummary>(`/api/v1/activities/summary?days=${days}`)])
      .then(([actionList, nextSummary]) => { if (mounted) { setActions(actionList.data); setSummary(nextSummary); } })
      .catch((cause: unknown) => { if (mounted) setError(messageFor(cause)); });
    return () => { mounted = false; };
  }, [days]);
  useEffect(() => { const timer = window.setTimeout(() => { void loadEntries(page); }, 0); return () => window.clearTimeout(timer); }, [loadEntries, page]);

  const actionOptions = useMemo(() => [{ value: "", label: "Tất cả hoạt động" }, ...actions.map((value) => ({ value, label: labelAction(value) }))], [actions]);

  async function purgeOldEntries() {
    setPurging(true); setError("");
    try { const result = await apiFetch<{ deleted: number }>("/api/v1/activities/purge", { method: "POST" }); setNotice(`Đã dọn ${result.deleted} bản ghi nhật ký.`); await loadEntries(1); await loadSummary(days); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setPurging(false); setConfirmPurge(false); }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setAppliedSearch(search.trim()); }

  return <WorkspacePageFrame active="activity" title="Hoạt động" requireAdmin scope="system">{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />QUẢN TRỊ <span className="eyebrow-separator">/</span> NHẬT KÝ</div><h1>Hoạt động</h1><p>Tra cứu các sự kiện đăng nhập, thay đổi tài khoản và cài đặt hệ thống.</p></div><div className="heading-actions"><button className="secondary-button" onClick={() => setConfirmPurge(true)} disabled={purging}><ShieldAlert size={15} />{purging ? "Đang dọn..." : "Dọn nhật ký cũ"}</button></div></div>
    {error && <div className="api-error" role="alert">{error}</div>}{notice && <div className="management-notice"><Activity size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}
    <section className="activity-summary-row"><article className="stat-card"><div className="stat-top"><span>Hoạt động trong {days} ngày</span><span className="stat-icon violet"><Activity size={17} /></span></div><div className="stat-value">{summary?.total ?? "—"}<span className="stat-unit">sự kiện</span></div><div className="stat-foot">Tổng hợp từ nhật ký BE</div></article><article className="stat-card"><div className="stat-top"><span>Loại hoạt động</span><span className="stat-icon blue"><Clock3 size={17} /></span></div><div className="stat-value">{Object.keys(summary?.byAction ?? {}).length}<span className="stat-unit">loại</span></div><div className="stat-foot">Có ghi nhận trong kỳ</div></article><div className="activity-window"><div className="activity-window-copy"><span className="activity-window-icon"><CalendarDays size={17} /></span><span><b>Khoảng tổng hợp</b><small>Thống kê nhật ký theo kỳ</small></span></div><div className="activity-window-select"><DropdownSelect value={days} options={[{ value: "7", label: "7 ngày qua" }, { value: "30", label: "30 ngày qua" }, { value: "90", label: "90 ngày qua" }, { value: "365", label: "365 ngày qua" }]} onChange={setDays} ariaLabel="Khoảng tổng hợp" className="dropdown-field" /></div></div></section>
    <section className="question-panel management-panel activity-panel"><div className="panel-heading"><div><div className="panel-title-line"><h2>Nhật ký hoạt động</h2><span className="count-pill">{total}</span></div><p>Nhật ký mới nhất hiển thị trước; mở từng dòng để xem metadata.</p></div><form className="management-toolbar" onSubmit={applyFilters}><label className="table-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm email người thao tác..." /></label><button className="secondary-button" type="submit">Tìm</button></form></div>
      <form className="management-filter-row" onSubmit={applyFilters}><label>Loại hoạt động<DropdownSelect value={action} options={actionOptions} onChange={(value) => { setAction(value); setPage(1); }} ariaLabel="Lọc hoạt động" className="dropdown-filter" /></label><label>Từ ngày<DatePicker value={from} onChange={(value) => { setFrom(value); setPage(1); }} ariaLabel="Lọc từ ngày" /></label><label>Đến ngày<DatePicker value={to} onChange={(value) => { setTo(value); setPage(1); }} ariaLabel="Lọc đến ngày" /></label><button type="button" className="reset-filter" onClick={() => { setSearch(""); setAppliedSearch(""); setAction(""); setFrom(""); setTo(""); setPage(1); }}>Xóa bộ lọc</button></form>
      <div className="table-scroll"><table className="mobile-card-table management-table activity-table"><thead><tr><th>THỜI GIAN</th><th>NGƯỜI THỰC HIỆN</th><th>HOẠT ĐỘNG</th><th>ĐỐI TƯỢNG</th><th>CHI TIẾT</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleString("vi-VN")}</td><td><b>{entry.actor?.fullName ?? "Khách"}</b><small>{entry.actorEmail ?? "Không xác định"}</small></td><td><span className="activity-action-pill">{labelAction(entry.action)}</span><small>{entry.action}</small></td><td>{entry.entityType ? <span className="exam-code">{entry.entityType}{entry.entityId ? ` · ${entry.entityId}` : ""}</span> : "—"}</td><td><button className="text-action" onClick={() => setSelected(entry)}>Xem chi tiết</button></td></tr>)}{!loading && entries.length === 0 && <tr><td colSpan={5}><div className="empty-state">Không có hoạt động phù hợp với bộ lọc.</div></td></tr>}{loading && <tr><td colSpan={5}><div className="empty-state">Đang tải nhật ký...</div></td></tr>}</tbody></table></div>
      <div className="table-footer"><span>Trang <b>{page}</b> · Hiển thị <b>{entries.length}</b> trong <b>{total}</b> hoạt động</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={14} /></button><span>{page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} aria-label="Trang sau"><ChevronRight size={14} /></button></div></div>
    </section>
    {confirmPurge && <ConfirmDeleteDialog title="Dọn nhật ký cũ?" subject="Nhật ký quá thời hạn lưu" description="Các bản ghi cũ hơn thời hạn lưu được cấu hình sẽ bị xóa." warning="Thao tác này không thể hoàn tác." confirmLabel="Dọn nhật ký" busy={purging} onCancel={() => setConfirmPurge(false)} onConfirm={() => void purgeOldEntries()} />}
    {selected && <Portal><div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title"><div className="modal-header"><div><span className="modal-kicker">ACTIVITY #{selected.id}</span><h2 id="activity-detail-title">{labelAction(selected.action)}</h2><p>{selected.actorEmail ?? "Khách"} · {new Date(selected.createdAt).toLocaleString("vi-VN")}</p></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Đóng"><X size={17} /></button></div><div className="activity-detail-grid"><span>Đối tượng<b>{selected.entityType ?? "—"} {selected.entityId ?? ""}</b></span><span>Địa chỉ IP<b>{selected.ipAddress ?? "—"}</b></span><span>User agent<b>{selected.userAgent ?? "—"}</b></span></div><h3 className="activity-meta-title">Metadata</h3><pre className="activity-metadata">{jsonText(selected.metadata)}</pre></section></div></Portal>}
  </div>}</WorkspacePageFrame>;
}
