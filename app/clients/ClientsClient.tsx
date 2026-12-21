"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Copy, Eye, EyeOff, KeyRound, Pencil, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck, Users, X } from "@/lib/icons";
import layout from "./clients.module.css";
import DropdownSelect from "@/components/DropdownSelect";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { apiRequest, copyText, errorText, formatDateTime, relativeTime } from "@/lib/api-code";
import { ALL_SCOPES, INTERNAL_SCOPE, clientErrors, codePattern, createClient, createToken, getClient, listClients, revokeToken, rotateToken, updateClient, type ApiClient, type ClientToken, type IssuedToken } from "@/lib/clients";
import Drawer from "@/components/exam/Drawer";
import Portal from "@/components/exam/Portal";
import styles from "@/components/exam/exam.module.css";

const activeOptions = [{ value: "", label: "Mọi trạng thái" }, { value: "true", label: "Đang hoạt động" }, { value: "false", label: "Đã tắt" }];
const tokenTone: Record<ClientToken["status"], string> = { ACTIVE: styles.ok, REVOKED: styles.fail, EXPIRED: styles.inactive };
const tokenLabel: Record<ClientToken["status"], string> = { ACTIVE: "Đang hiệu lực", REVOKED: "Đã thu hồi", EXPIRED: "Hết hạn" };

export default function ClientsClient() {
  const [clients, setClients] = useState<ApiClient[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<ApiClient | "new" | null>(null);
  const [detail, setDetail] = useState<ApiClient | null>(null);
  const [issued, setIssued] = useState<{ token: IssuedToken; client: ApiClient } | null>(null);

  const load = useCallback(async (target = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(target), limit: "20" });
    if (applied) params.set("search", applied);
    if (activeFilter) params.set("isActive", activeFilter);
    try { const result = await listClients(params); setClients(result.data); setPage(result.pagination.page); setTotal(result.pagination.total); setTotalPages(Math.max(result.pagination.totalPages, 1)); }
    catch (cause) { setError(errorText(cause, clientErrors)); }
    finally { setLoading(false); }
  }, [activeFilter, applied, page]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(page); }, 0); return () => window.clearTimeout(timer); }, [load, page]);

  async function openDetail(client: ApiClient) {
    try { setDetail(await getClient(client.id)); } catch (cause) { setError(errorText(cause, clientErrors)); }
  }
  async function refreshDetail(id: number) { setDetail(await getClient(id)); await load(page); }

  const activeClients = clients.filter((client) => client.isActive).length;
  const activeTokens = clients.reduce((sum, client) => sum + (client.tokenCount?.active ?? 0), 0);
  const inactiveTokens = clients.reduce((sum, client) => sum + Math.max((client.tokenCount?.total ?? 0) - (client.tokenCount?.active ?? 0), 0), 0);

  return <WorkspacePageFrame active="clients" title="Client tích hợp" requireAdmin scope="system">{() => <div className="content-wrap">
    <div className="page-heading">
      <div><div className="eyebrow"><span className="eyebrow-dot" />Tích hợp <span className="eyebrow-separator">/</span> CLIENT</div><h1>Client tích hợp</h1><p>Quản lý client bên ngoài có scope giới hạn và client nội bộ được gọi API với quyền Admin.</p></div>
      <div className="heading-actions"><a className="secondary-button" href="/client-api-docs" target="_blank" rel="noreferrer">Hướng dẫn API bên thứ ba</a><button className="primary-button" onClick={() => setForm("new")}><Plus size={17} />Thêm client</button></div>
    </div>
    {error && <div className="api-error" role="alert">{error}</div>}
    {notice && <div className="management-notice"><ShieldCheck size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}

    <section className={`stats-grid ${layout.summaryGrid}`} aria-label="Thống kê client">
      <article className="stat-card"><div className="stat-top"><span>Tổng client</span><span className="stat-icon violet"><Users size={17} /></span></div><div className="stat-value">{total}</div><div className="stat-foot">Đã đăng ký trong hệ thống</div></article>
      <article className="stat-card"><div className="stat-top"><span>Client hoạt động · trang này</span><span className="stat-icon mint"><ShieldCheck size={17} /></span></div><div className="stat-value">{activeClients}</div><div className="stat-foot">Được phép gọi API</div></article>
      <article className="stat-card"><div className="stat-top"><span>Token hiệu lực · trang này</span><span className="stat-icon blue"><KeyRound size={17} /></span></div><div className="stat-value">{activeTokens}</div><div className="stat-foot">Sẵn sàng xác thực</div></article>
      <article className="stat-card"><div className="stat-top"><span>Token hết hạn/thu hồi · trang này</span><span className="stat-icon amber"><ShieldAlert size={17} /></span></div><div className="stat-value">{inactiveTokens}</div><div className="stat-foot">Đã thu hồi hoặc hết hạn</div></article>
    </section>

    <section className={`question-panel management-panel ${layout.managementPanel}`}>
      <div className={`panel-heading ${layout.panelHeading}`}><div><div className="panel-title-line"><h2>Danh sách client</h2><span className="count-pill">{total}</span></div><p>Token chỉ lưu dạng băm và chỉ hiển thị một lần khi tạo.</p></div>
        <form className={`panel-actions ${layout.toolbar}`} onSubmit={(event) => { event.preventDefault(); setPage(1); setApplied(search.trim()); }}>
          <label className={layout.clientSearch}><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm client" aria-label="Tìm client" /></label>
          <DropdownSelect className={`dropdown-filter ${layout.filter}`} value={activeFilter} options={activeOptions} onChange={(value) => { setPage(1); setActiveFilter(value); }} ariaLabel="Lọc trạng thái" />
        </form>
      </div>
      <div className="table-scroll"><table className={`mobile-card-table management-table ${layout.managementTable}`}><thead><tr><th>Client</th><th>Matching key</th><th>Quyền</th><th>Token</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>
        {clients.map((client) => <tr key={client.id}>
          <td data-label="Client"><b>{client.name}</b><small className={styles.hint}>{client.code}</small></td>
          <td data-label="Matching key"><div className={layout.matchingKey}><span className={styles.mono}>{client.matchingKey}</span><button className={styles.copy} onClick={() => void copyText(client.matchingKey)} aria-label="Sao chép matching key"><Copy size={12} /></button></div></td>
          <td data-label="Quyền"><div className={layout.scopes}>{client.scopes.map((scope) => <span key={scope} className={styles.chip}>{scope}</span>)}</div></td>
          <td data-label="Token">{client.tokenCount?.active ?? 0}/{client.tokenCount?.total ?? 0}</td>
          <td data-label="Trạng thái"><span className={`${styles.badge} ${client.isActive ? styles.approved : styles.inactive}`}>{client.isActive ? "Hoạt động" : "Đã tắt"}</span></td>
          <td data-label="Thao tác"><div className="row-actions"><button className={styles.iconBtn} onClick={() => void openDetail(client)} aria-label={`Xem token của ${client.name}`} title="Token"><KeyRound size={15} /></button><button className={styles.iconBtn} onClick={() => setForm(client)} aria-label={`Sửa ${client.name}`} title="Sửa"><Pencil size={15} /></button></div></td>
        </tr>)}
        {!loading && clients.length === 0 && <tr><td colSpan={6}><div className="empty-state"><Users size={20} /><b>Chưa có client nào</b><span>Thêm client để cấp token cho hệ thống bên ngoài.</span></div></td></tr>}
        {loading && <tr><td colSpan={6}><div className="empty-state">Đang tải client...</div></td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Trang <b>{page}</b> · <b>{clients.length}</b> / <b>{total}</b> client</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={15} /></button><button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} aria-label="Trang sau"><ChevronRight size={15} /></button></div></div>
    </section>

    {form && <ClientForm client={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={async (message) => { setForm(null); setNotice(message); await load(form === "new" ? 1 : page); }} />}
    {detail && <ClientDrawer client={detail} onClose={() => setDetail(null)} onChanged={refreshDetail} onIssued={(token) => setIssued({ token, client: detail })} onError={(message) => setError(message)} />}
    {issued && <TokenModal token={issued.token} client={issued.client} onClose={() => setIssued(null)} />}
  </div>}</WorkspacePageFrame>;
}

function ClientForm({ client, onClose, onSaved }: { client: ApiClient | null; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const [scopes, setScopes] = useState<string[]>(client?.scopes.filter((scope) => ALL_SCOPES.some((known) => known.value === scope)) ?? ALL_SCOPES.map((scope) => scope.value));
  const [internalMode, setInternalMode] = useState(client?.scopes.includes(INTERNAL_SCOPE) ?? false);
  const [subjectIds, setSubjectIds] = useState<number[]>(client?.subjectIds ?? []);
  const [subjects, setSubjects] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [subjectQuery, setSubjectQuery] = useState("");
  const visibleSubjects = subjects.filter((subject) =>
    !subjectQuery.trim() || (subject.code + " " + subject.name).toLocaleLowerCase().includes(subjectQuery.trim().toLocaleLowerCase()),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [codeError, setCodeError] = useState("");

  useEffect(() => { void apiRequest<Array<{ id: number; code: string; name: string; isActive?: boolean }>>("/api/v1/subjects").then((rows) => setSubjects(rows.filter((row) => row.isActive !== false))).catch((cause) => setError(errorText(cause))); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (key: string) => String(values.get(key) ?? "").trim();
    const code = text("code");
    if (!client && (code.length < 1 || code.length > 50 || !codePattern.test(code))) { setCodeError("Mã gồm 1–50 ký tự chữ/số, có thể chứa _ . -, bắt đầu bằng chữ hoặc số."); return; }
    setCodeError(""); setSaving(true); setError("");
    const body = { name: text("name"), contactEmail: text("contactEmail") || null, scopes: internalMode ? [INTERNAL_SCOPE] : scopes, subjectIds: internalMode ? [] : subjectIds };
    try {
      if (client) { await updateClient(client.id, { ...body, isActive: client.isActive }); await onSaved("Đã cập nhật client."); }
      else { await createClient({ ...body, code, ...(text("matchingKey") ? { matchingKey: text("matchingKey") } : {}) }); await onSaved("Đã tạo client. Hãy mở mục Token để cấp token đầu tiên."); }
    } catch (cause) { setError(errorText(cause, clientErrors)); }
    finally { setSaving(false); }
  }
  function toggle(scope: string) { setScopes((current) => current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]); }
  function toggleInternal(enabled: boolean) {
    setInternalMode(enabled);
    setScopes(enabled ? [INTERNAL_SCOPE] : ALL_SCOPES.map((scope) => scope.value));
    setSubjectIds([]);
  }

  return <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }}><form className={styles.dialog} onSubmit={(event) => void submit(event)} role="dialog" aria-modal="true" aria-labelledby="client-form-title">
    <div className={styles.dialogHead}><div><h3 id="client-form-title">{client ? "Sửa client" : "Thêm client"}</h3><p>{internalMode ? "Client nội bộ dùng token để gọi API với quyền Admin." : "Client bên ngoài chỉ được cấp quyền đã chọn."}</p></div><button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Đóng"><X size={16} /></button></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <label className={styles.field}>Mã client<input name="code" defaultValue={client?.code ?? ""} disabled={Boolean(client)} maxLength={50} placeholder="Ví dụ: research-lab-a" autoFocus={!client} />{codeError && <span className={styles.error} style={{ margin: 0 }}>{codeError}</span>}</label>
    <label className={styles.field}>Tên client<input name="name" defaultValue={client?.name ?? ""} required maxLength={150} /></label>
    <label className={styles.field}>Email liên hệ<input name="contactEmail" type="email" defaultValue={client?.contactEmail ?? ""} maxLength={255} /></label>
    <fieldset className={layout.clientMode}>
      <legend>Loại client</legend>
      <div className={layout.clientModeChoices}>
        <label className={layout.clientModeOption + (internalMode ? "" : " " + layout.clientModeOptionActive)}>
          <input type="radio" name="client-mode" checked={!internalMode} onChange={() => toggleInternal(false)} />
          <span><b>Bên ngoài</b><small>Chỉ gọi các quyền và môn đã cấp.</small></span>
        </label>
        <label className={layout.clientModeOption + (internalMode ? " " + layout.clientModeOptionActive : "")}>
          <input type="radio" name="client-mode" checked={internalMode} onChange={() => toggleInternal(true)} />
          <span><b>Nội bộ · api:internal</b><small>Gọi API với quyền Admin.</small></span>
        </label>
      </div>
    </fieldset>
    {!internalMode && <fieldset className={layout.subjectPicker}>
      <legend>Môn học được cấp quyền</legend>
      <div className={layout.subjectPickerMeta}><span>Client chỉ đọc và tải đề đã duyệt trong các môn này.</span><b>{subjectIds.length}/{subjects.length} môn</b></div>
      <label className={layout.subjectSearch}><Search size={14} /><input value={subjectQuery} onChange={(event) => setSubjectQuery(event.target.value)} placeholder="Tìm theo mã hoặc tên môn..." aria-label="Tìm môn học" /></label>
      <div className={layout.subjectList} role="group" aria-label="Môn học được cấp quyền">
        {visibleSubjects.map((subject) => <label key={subject.id} className={layout.subjectOption}><input type="checkbox" checked={subjectIds.includes(subject.id)} onChange={() => setSubjectIds((current) => current.includes(subject.id) ? current.filter((id) => id !== subject.id) : [...current, subject.id])} /><span><b>{subject.code}</b><small>{subject.name}</small></span></label>)}
        {visibleSubjects.length === 0 && <p className={layout.subjectEmpty}>{subjects.length ? "Không tìm thấy môn học." : "Đang tải danh sách môn học hoặc chưa có môn hoạt động."}</p>}
      </div>
      {subjectIds.length > 0 && <button type="button" className={layout.clearSubjects} onClick={() => setSubjectIds([])}>Bỏ chọn tất cả</button>}
    </fieldset>}
    {internalMode && <p className={styles.error} role="alert">Token này có toàn quyền như tài khoản Admin đã bật chế độ nội bộ. Chỉ dùng server-to-server, qua HTTPS và thu hồi ngay nếu lộ.</p>}
    {!client && <label className={styles.field}>Matching key (để trống để tự sinh)<input name="matchingKey" maxLength={64} /><small className={styles.hint}>Mã đối chiếu công khai; file xuất kèm mã/tên client và matching key. Token chỉ dùng để xác thực.</small></label>}
    {!internalMode && <div className={styles.scopeList} role="group" aria-label="Quyền">{ALL_SCOPES.map((scope) => <label key={scope.value} className={styles.scopeItem}><input type="checkbox" checked={scopes.includes(scope.value)} onChange={() => toggle(scope.value)} /><span><b className={styles.mono}>{scope.label}</b><small>{scope.help}</small></span></label>)}</div>}
    <div className={styles.dialogFoot}><button type="button" className={styles.btn} onClick={onClose}>Hủy</button><button className={`${styles.btn} ${styles.btnPrimary}`} disabled={saving || (!internalMode && scopes.length === 0)}>{saving ? "Đang lưu..." : client ? "Lưu thay đổi" : "Tạo client"}</button></div>
  </form></div></Portal>;
}

function ClientDrawer({ client, onClose, onChanged, onIssued, onError }: { client: ApiClient; onClose: () => void; onChanged: (id: number) => Promise<void>; onIssued: (token: IssuedToken) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState("");
  const [days, setDays] = useState("");

  function expiry() {
    const count = Number(days);
    return days && Number.isFinite(count) && count > 0 ? new Date(Date.now() + count * 86_400_000).toISOString() : undefined;
  }
  async function act(key: string, action: () => Promise<IssuedToken | unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key); onError("");
    try { const result = await action(); await onChanged(client.id); if (result && typeof result === "object" && "token" in result) onIssued(result as IssuedToken); }
    catch (cause) { onError(errorText(cause, clientErrors)); }
    finally { setBusy(""); }
  }
  const tokens = client.tokens ?? [];

  return <Drawer label={`Token của ${client.name}`} onClose={onClose}>
    <div className={styles.dialogHead}><div><h3>{client.name}</h3><p className={styles.mono}>{client.code}</p></div><button className={styles.iconBtn} onClick={onClose} aria-label="Đóng"><X size={16} /></button></div>
    <dl className={styles.kv}><dt>Matching key</dt><dd className={styles.mono}>{client.matchingKey}</dd><dt>Quyền</dt><dd>{client.scopes.map((scope) => <span key={scope} className={styles.chip}>{scope}</span>)}</dd><dt>Trạng thái</dt><dd>{client.isActive ? "Đang hoạt động" : "Đã tắt (token không dùng được)"}</dd></dl>
    <div className={styles.row} style={{ margin: "18px 0 10px" }}>
      <h4 style={{ margin: 0 }}>Token</h4><span className={styles.spacer} />
      <label className={styles.hint} style={{ margin: 0 }}>Hết hạn sau <input type="number" min={1} max={3650} value={days} onChange={(event) => setDays(event.target.value)} placeholder="ngày" style={{ width: 70 }} /></label>
      <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy !== ""} onClick={() => void act("create", () => createToken(client.id, expiry()))}><Plus size={14} />Tạo token</button>
    </div>
    {tokens.length === 0 ? <p className={styles.note}>Client chưa có token nào.</p> : <ul className={styles.timeline}>{tokens.map((token) => <li key={token.id}>
      <div className={styles.row}><span className={styles.mono}>{token.prefix}…</span><span className={`${styles.badge} ${tokenTone[token.status]}`}>{tokenLabel[token.status]}</span></div>
      <small>Tạo {formatDateTime(token.createdAt)} · Hết hạn {token.expiresAt ? formatDateTime(token.expiresAt) : "không giới hạn"}</small>
      <small>Dùng gần nhất: {relativeTime(token.lastUsedAt)}{token.rotatedFromId ? " · thay thế token cũ" : ""}</small>
      {token.status !== "REVOKED" && <div className={styles.row} style={{ marginTop: 8 }}>
        <button className={styles.btn} disabled={busy !== ""} onClick={() => void act(`rotate-${token.id}`, () => rotateToken(client.id, token.id, expiry()), "Xoay vòng sẽ tạo token mới và thu hồi token này ngay lập tức. Tiếp tục?")}><RefreshCw size={14} />Xoay vòng</button>
        {token.status === "ACTIVE" && <button className={`${styles.btn} ${styles.btnDanger}`} disabled={busy !== ""} onClick={() => void act(`revoke-${token.id}`, () => revokeToken(client.id, token.id), "Thu hồi token này? Hệ thống đang dùng nó sẽ mất quyền ngay.")}>Thu hồi</button>}
      </div>}
    </li>)}</ul>}
  </Drawer>;
}

function TokenModal({ token, client, onClose }: { token: IssuedToken; client: ApiClient; onClose: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const masked = `${token.token.slice(0, 13)}${"•".repeat(24)}`;

  return <Portal><div className="modal-backdrop" style={{ zIndex: 1300 }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="token-title">
    <div className={styles.dialogHead}><div><h3 id="token-title">Token cho {client.name}</h3><p>Sao chép và lưu vào nơi an toàn ngay bây giờ.</p></div></div>
    <p className={styles.warn}><b>Token chỉ hiển thị một lần, không thể xem lại.</b> Nếu mất, hãy xoay vòng để tạo token mới.</p>
    <div className={styles.tokenBox}><span className={styles.mono} style={{ flex: 1 }}>{revealed ? token.token : masked}</span>
      <button className={styles.iconBtn} onClick={() => setRevealed((value) => !value)} aria-label={revealed ? "Ẩn token" : "Hiện token"}>{revealed ? <EyeOff size={15} /> : <Eye size={15} />}</button>
      <button className={styles.iconBtn} onClick={async () => { if (await copyText(token.token)) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); } }} aria-label="Sao chép token"><Copy size={15} /></button></div>
    {copied && <p className={styles.hint}>Đã sao chép.</p>}
    <p className={styles.note} style={{ marginTop: 12 }}>Gửi qua HTTPS trong header: <span className={styles.mono}>Authorization: Bearer &lt;token&gt;</span><br />Ví dụ: <span className={styles.mono}>GET /api/v1/client/exam-forms/{"{id}"}/export?format=json</span><br />Gọi tới địa chỉ <b>máy chủ API</b> của hệ thống, không phải địa chỉ trang web quản trị.</p>
    <label className={styles.check}><input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />Tôi đã sao chép và lưu token này.</label>
    <div className={styles.dialogFoot}><button className={`${styles.btn} ${styles.btnPrimary}`} disabled={!saved} onClick={onClose}>Đóng</button></div>
  </section></div></Portal>;
}
