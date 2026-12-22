"use client";
import Portal from "@/components/exam/Portal";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, KeyRound, Pencil, Plus, Search, ShieldCheck, UnlockKeyhole, UserRound, UserRoundX, X } from "@/lib/icons";
import DropdownSelect from "@/components/DropdownSelect";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, apiFetch } from "@/lib/api";

type Account = { id: number; email: string; fullName: string; role: "ADMIN" | "MANAGER" | "LECTURER"; subjectIds: number[]; isActive: boolean; lastLoginAt: string | null; createdAt: string; updatedAt: string };
type SubjectOption = { id: number; code: string; name: string };
type AccountList = { data: Account[]; pagination: { page: number; limit: number; total: number; totalPages: number } };

function messageFor(error: unknown) { return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API."; }
const roleOptions = [{ value: "", label: "Tất cả vai trò" }, { value: "ADMIN", label: "Quản trị viên" }, { value: "MANAGER", label: "Quản lý" }, { value: "LECTURER", label: "Giảng viên" }];
const statusOptions = [{ value: "", label: "Mọi trạng thái" }, { value: "true", label: "Đang hoạt động" }, { value: "false", label: "Đã khóa" }];
const formRoleOptions = roleOptions.slice(1);

function AssignedSubjectsField({ subjects, defaultValue }: { subjects: SubjectOption[]; defaultValue: number[] }) {
  const options = subjects.map(({ id, code, name }) => ({ value: id, label: `${code} · ${name}` }));
  for (const id of defaultValue) {
    if (!options.some((option) => option.value === id)) {
      options.push({ value: id, label: `Môn học #${id}` });
    }
  }

  return (
    <div className="form-full flex flex-col gap-1.5">
      <label htmlFor="account-subjects">Môn học được phân công</label>
      <Select items={options} name="subjectIds" multiple defaultValue={defaultValue} modal={false}>
        <SelectTrigger
          id="account-subjects"
          aria-describedby="account-subjects-hint"
          disabled={options.length === 0}
          className="w-full bg-background text-[11px] data-[size=default]:h-[37px]"
        >
          <SelectValue className="min-w-0">
            {(selected: number[]) => (
              <span className="min-w-0 truncate">
                {selected.length > 1
                  ? `${selected.length} môn đã chọn`
                  : options.find((option) => option.value === selected[0])?.label ?? "Chọn môn học"}
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} positionerClassName="z-[1200]">
          {options.map(({ value, label }) => (
            <SelectItem key={value} value={value} className="min-h-8 text-[11px]">
              <span className="whitespace-normal break-words">{label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <small id="account-subjects-hint" className="form-field-hint">
        {options.length === 0 && "Chưa có môn học để chọn. "}Admin có quyền trên toàn hệ thống.
      </small>
    </div>
  );
}

export default function UsersPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [emailError, setEmailError] = useState("");
  const [accountDialog, setAccountDialog] = useState<Account | "new" | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<Account | null>(null);

  const loadAccounts = useCallback(async (targetPage = page) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(targetPage), limit: "20", sortBy: "createdAt", sortOrder: "desc" });
    if (appliedSearch) params.set("search", appliedSearch);
    if (role) params.set("role", role);
    if (active) params.set("isActive", active);
    try {
      const result = await apiFetch<AccountList>(`/api/v1/accounts?${params.toString()}`);
      setAccounts(result.data); setPage(result.pagination.page); setTotal(result.pagination.total); setTotalPages(Math.max(result.pagination.totalPages, 1));
    } catch (cause) { setError(messageFor(cause)); }
    finally { setLoading(false); }
  }, [active, appliedSearch, page, role]);

  useEffect(() => { const timer = window.setTimeout(() => { void loadAccounts(page); }, 0); return () => window.clearTimeout(timer); }, [loadAccounts, page]);
  useEffect(() => { void apiFetch<SubjectOption[]>("/api/v1/subjects").then(setSubjects).catch(() => setSubjects([])); }, []);

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim();
    if (!email.toLowerCase().endsWith("@fpt.edu.vn")) {
      setEmailError("Email phải có đuôi @fpt.edu.vn.");
      const emailInput = event.currentTarget.elements.namedItem("email");
      if (emailInput instanceof HTMLInputElement) emailInput.focus();
      return;
    }
    setEmailError("");
    const subjectIds = values.getAll("subjectIds").map(Number).filter(Number.isSafeInteger);
    const body: Record<string, unknown> = { email, fullName: String(values.get("fullName")).trim(), role: String(values.get("role")), subjectIds };
    if (accountDialog === "new") body.password = String(values.get("password"));
    setSaving(true); setError("");
    try {
      if (accountDialog === "new") await apiFetch<Account>("/api/v1/accounts", { method: "POST", body: JSON.stringify(body) });
      else if (accountDialog) await apiFetch<Account>(`/api/v1/accounts/${accountDialog.id}`, { method: "PATCH", body: JSON.stringify(body) });
      setAccountDialog(null); setNotice(accountDialog === "new" ? "Đã tạo người dùng." : "Đã cập nhật tài khoản."); await loadAccounts(accountDialog === "new" ? 1 : page);
    } catch (cause) { setError(messageFor(cause)); }
    finally { setSaving(false); }
  }

  async function toggleStatus(account: Account) {
    const nextActive = !account.isActive;
    if (!window.confirm(`${nextActive ? "Kích hoạt" : "Khóa"} tài khoản ${account.email}?${nextActive ? "" : " Các phiên đăng nhập hiện tại sẽ bị thu hồi."}`)) return;
    setError("");
    try { await apiFetch<Account>(`/api/v1/accounts/${account.id}/status`, { method: "PATCH", body: JSON.stringify({ isActive: nextActive }) }); setNotice(nextActive ? "Đã kích hoạt tài khoản." : "Đã khóa tài khoản và thu hồi phiên."); await loadAccounts(); }
    catch (cause) { setError(messageFor(cause)); }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!passwordTarget) return;
    const values = new FormData(event.currentTarget); setSaving(true); setError("");
    try { await apiFetch<void>(`/api/v1/accounts/${passwordTarget.id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: String(values.get("newPassword")) }) }); setPasswordTarget(null); setNotice(`Đã đặt lại mật khẩu cho ${passwordTarget.email}; các phiên cũ đã bị thu hồi.`); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setSaving(false); }
  }

  async function unlockAccount(account: Account) {
    if (!window.confirm(`Gỡ khóa đăng nhập cho ${account.email}?`)) return;
    setError("");
    try { await apiFetch<void>(`/api/v1/accounts/${account.id}/unlock`, { method: "POST" }); setNotice(`Đã gỡ khóa đăng nhập cho ${account.email}.`); }
    catch (cause) { setError(messageFor(cause)); }
  }

  return <WorkspacePageFrame active="users" title="Người dùng" requireAdmin scope="system">{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />QUẢN TRỊ <span className="eyebrow-separator">/</span> TÀI KHOẢN</div><h1>Người dùng</h1><p>Tạo tài khoản, phân quyền và quản lý trạng thái đăng nhập của Admin, Manager.</p></div><div className="heading-actions"><button className="primary-button" onClick={() => { setEmailError(""); setAccountDialog("new"); }}><Plus size={16} />Thêm người dùng</button></div></div>
    {error && <div className="api-error" role="alert">{error}</div>}{notice && <div className="management-notice"><UserRound size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}
    <section className="stats-grid"><article className="stat-card"><div className="stat-top"><span>Tổng tài khoản</span><span className="stat-icon violet"><UserRound size={17} /></span></div><div className="stat-value">{total}<span className="stat-unit">tài khoản</span></div><div className="stat-foot">Theo bộ lọc hiện tại</div></article><article className="stat-card"><div className="stat-top"><span>Admin</span><span className="stat-icon blue"><ShieldCheck size={17} /></span></div><div className="stat-value">{accounts.filter((account) => account.role === "ADMIN").length}<span className="stat-unit">trang này</span></div><div className="stat-foot">Vai trò quản trị</div></article><article className="stat-card"><div className="stat-top"><span>Manager</span><span className="stat-icon mint"><UserRound size={17} /></span></div><div className="stat-value">{accounts.filter((account) => account.role === "MANAGER").length}<span className="stat-unit">trang này</span></div><div className="stat-foot">Vai trò quản lý</div></article><article className="stat-card"><div className="stat-top"><span>Đã khóa</span><span className="stat-icon amber"><UserRoundX size={17} /></span></div><div className="stat-value">{accounts.filter((account) => !account.isActive).length}<span className="stat-unit">trang này</span></div><div className="stat-foot">Có thể kích hoạt lại</div></article></section>
    <section className="question-panel management-panel users-panel"><div className="panel-heading"><div><div className="panel-title-line"><h2>Danh sách tài khoản</h2><span className="count-pill">{total}</span></div><p>API BE giới hạn các thao tác quản lý tài khoản cho ADMIN.</p></div><form className="management-toolbar" onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedSearch(search.trim()); }}><label className="table-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên hoặc email..." /></label><DropdownSelect value={role} options={roleOptions} onChange={(value) => { setRole(value); setPage(1); }} ariaLabel="Lọc vai trò" className="dropdown-filter"/><DropdownSelect value={active} options={statusOptions} onChange={(value) => { setActive(value); setPage(1); }} ariaLabel="Lọc trạng thái" className="dropdown-filter"/></form></div>
      <div className="table-scroll"><table className="mobile-card-table management-table users-table"><thead><tr><th>NGƯỜI DÙNG</th><th>VAI TRÒ</th><th>TRẠNG THÁI</th><th>ĐĂNG NHẬP GẦN NHẤT</th><th>NGÀY TẠO</th><th>THAO TÁC</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.id}><td><b>{account.fullName}</b><small>{account.email}</small></td><td><span className={`role-pill ${account.role === "ADMIN" ? "role-admin" : account.role === "MANAGER" ? "role-manager" : "role-lecturer"}`}>{account.role === "ADMIN" ? "Quản trị viên" : account.role === "MANAGER" ? "Quản lý" : "Giảng viên"}</span></td><td><span className={`status-pill ${account.isActive ? "status-active" : "status-inactive"}`}>{account.isActive ? "Đang hoạt động" : "Đã khóa"}</span></td><td>{account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString("vi-VN") : <span className="management-muted">Chưa đăng nhập</span>}</td><td>{new Date(account.createdAt).toLocaleDateString("vi-VN")}</td><td><div className="management-actions"><button title="Chỉnh sửa" aria-label={`Sửa ${account.email}`} onClick={() => setAccountDialog(account)}><Pencil size={14} /></button><button title="Đặt lại mật khẩu" aria-label={`Đặt lại mật khẩu ${account.email}`} onClick={() => setPasswordTarget(account)}><KeyRound size={14} /></button><button title="Gỡ khóa đăng nhập" aria-label={`Gỡ khóa ${account.email}`} onClick={() => void unlockAccount(account)}><UnlockKeyhole size={14} /></button><button title={account.isActive ? "Khóa tài khoản" : "Kích hoạt tài khoản"} aria-label={`${account.isActive ? "Khóa" : "Kích hoạt"} ${account.email}`} onClick={() => void toggleStatus(account)}>{account.isActive ? <UserRoundX size={14} /> : <ShieldCheck size={14} />}</button></div></td></tr>)}{!loading && accounts.length === 0 && <tr><td colSpan={6}><div className="empty-state">Không tìm thấy tài khoản phù hợp.</div></td></tr>}{loading && <tr><td colSpan={6}><div className="empty-state">Đang tải tài khoản...</div></td></tr>}</tbody></table></div>
      <div className="table-footer"><span>Trang <b>{page}</b> · Hiển thị <b>{accounts.length}</b> trong <b>{total}</b> tài khoản</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={14} /></button><span>{page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} aria-label="Trang sau"><ChevronRight size={14} /></button></div></div>
    </section>
    {accountDialog && <Portal><div className="modal-backdrop"><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="account-dialog-title"><div className="modal-header"><div><span className="modal-kicker">ACCOUNT</span><h2 id="account-dialog-title">{accountDialog === "new" ? "Tạo người dùng" : "Chỉnh sửa tài khoản"}</h2><p>Thay đổi được lưu trực tiếp qua API quản trị.</p></div><button className="icon-button" onClick={() => setAccountDialog(null)} aria-label="Đóng"><X size={17} /></button></div><form onSubmit={(event) => void saveAccount(event)}><div className="form-grid"><label>Họ và tên<input name="fullName" required maxLength={150} defaultValue={accountDialog === "new" ? "" : accountDialog.fullName} /></label><label>Email<input name="email" type="email" required autoComplete="email" autoCapitalize="none" placeholder="ten@fpt.edu.vn" defaultValue={accountDialog === "new" ? "" : accountDialog.email} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? "account-email-error" : "account-email-hint"} onChange={() => setEmailError("")} /><small id={emailError ? "account-email-error" : "account-email-hint"} className={emailError ? "form-field-error" : "form-field-hint"}>{emailError || "Chỉ chấp nhận email có đuôi @fpt.edu.vn."}</small></label>{accountDialog === "new" && <label className="form-full">Mật khẩu khởi tạo<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>}<label className="form-full">Vai trò<DropdownSelect name="role" defaultValue={accountDialog === "new" ? "MANAGER" : accountDialog.role} options={formRoleOptions} ariaLabel="Vai trò tài khoản" className="dropdown-field" /></label><AssignedSubjectsField key={accountDialog === "new" ? "new" : accountDialog.id} subjects={subjects} defaultValue={accountDialog === "new" ? [] : accountDialog.subjectIds} /></div><div className="modal-footer"><button className="secondary-button" type="button" onClick={() => setAccountDialog(null)}>Hủy</button><button className="primary-button" disabled={saving}>{saving ? "Đang lưu..." : "Lưu tài khoản"}</button></div></form></section></div></Portal>}
    {passwordTarget && <Portal><div className="modal-backdrop"><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="password-dialog-title"><div className="modal-header"><div><span className="modal-kicker">SECURITY</span><h2 id="password-dialog-title">Đặt lại mật khẩu</h2><p>{passwordTarget.fullName} · {passwordTarget.email}; phiên đăng nhập hiện tại sẽ bị thu hồi.</p></div><button className="icon-button" onClick={() => setPasswordTarget(null)} aria-label="Đóng"><X size={17} /></button></div><form onSubmit={(event) => void resetPassword(event)}><div className="form-grid"><label className="form-full">Mật khẩu mới<input name="newPassword" type="password" required minLength={8} autoComplete="new-password" /></label></div><div className="modal-footer"><button className="secondary-button" type="button" onClick={() => setPasswordTarget(null)}>Hủy</button><button className="primary-button" disabled={saving}>{saving ? "Đang cập nhật..." : "Đặt lại mật khẩu"}</button></div></form></section></div></Portal>}
  </div>}</WorkspacePageFrame>;
}
