"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { RotateCcw, Save, Settings2, ShieldCheck, X } from "@/lib/icons";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";

type Setting = { key: string; group: string; description: string; value: number; defaultValue: number; isDefault: boolean; updatedAt: string | null; updatedBy: { id: number; email: string; fullName: string } | null };
type SettingList = { data: Setting[] };
function messageFor(error: unknown) { return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API."; }
const groupNames: Record<string, string> = { Security: "Bảo mật", Activity: "Nhật ký hoạt động", Media: "Tải lên tệp" };
const settingBounds: Record<string, { min: number; max: number }> = {
  "auth.sessionTtlHours": { min: 1, max: 720 },
  "auth.maxFailedLogins": { min: 3, max: 20 },
  "auth.lockoutMinutes": { min: 1, max: 1440 },
  "auth.passwordMinLength": { min: 8, max: 128 },
  "activity.retentionDays": { min: 0, max: 3650 },
  "media.audioMaxMb": { min: 1, max: 30 },
  "media.imageMaxMb": { min: 1, max: 12 },
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await apiFetch<SettingList>("/api/v1/settings"); setSettings(result.data); setDrafts({}); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void loadSettings(); }, 0); return () => window.clearTimeout(timer); }, [loadSettings]);

  const changed = useMemo(() => Object.entries(drafts).filter(([key, value]) => {
    const setting = settings.find((candidate) => candidate.key === key);
    return setting && (value.trim() === "" || Number(value) !== setting.value);
  }), [drafts, settings]);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values: Record<string, number> = {};
    for (const [key, value] of changed) {
      const numberValue = Number(value);
      if (!Number.isInteger(numberValue)) { setError(`${key}: giá trị phải là số nguyên.`); return; }
      values[key] = numberValue;
    }
    if (!Object.keys(values).length) return;
    setSaving(true); setError("");
    try { await apiFetch<SettingList>("/api/v1/settings", { method: "PATCH", body: JSON.stringify(values) }); setNotice(`Đã lưu ${Object.keys(values).length} cài đặt.`); await loadSettings(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setSaving(false); }
  }

  async function resetSetting(setting: Setting) {
    if (!window.confirm(`Khôi phục “${setting.description}” về giá trị mặc định (${setting.defaultValue})?`)) return;
    setSaving(true); setError("");
    try { await apiFetch<{ data: Setting }>(`/api/v1/settings/${encodeURIComponent(setting.key)}`, { method: "DELETE" }); setNotice(`Đã khôi phục ${setting.key} về mặc định.`); await loadSettings(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setSaving(false); }
  }

  const groups = useMemo(() => [...new Set(settings.map((setting) => setting.group))], [settings]);

  return <WorkspacePageFrame active="settings" title="Cài đặt" requireAdmin scope="system">{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />QUẢN TRỊ <span className="eyebrow-separator">/</span> HỆ THỐNG</div><h1>Cài đặt</h1><p>Điều chỉnh chính sách đăng nhập và thời hạn lưu nhật ký theo cấu hình backend.</p></div><div className="heading-actions"><button className="primary-button" onClick={(event) => { const form = event.currentTarget.closest(".content-wrap")?.querySelector("form"); form?.requestSubmit(); }} disabled={saving || loading || changed.length === 0}><Save size={15} />{saving ? "Đang lưu..." : `Lưu thay đổi${changed.length ? ` (${changed.length})` : ""}`}</button></div></div>
    {error && <div className="api-error" role="alert">{error}</div>}{notice && <div className="management-notice"><Settings2 size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}
    <div className="settings-note"><ShieldCheck size={16} /><span>Chỉ ADMIN có quyền sửa. Backend xác thực từng giá trị trước khi lưu toàn bộ thay đổi. Giới hạn upload ở đây áp dụng trong ứng dụng; reverse proxy cần cho phép request lớn ít nhất bằng giới hạn tệp cao nhất đã cấu hình.</span></div>
    <form onSubmit={(event) => void saveSettings(event)} className="settings-groups">{groups.map((group) => <section className="question-panel settings-panel" key={group}><div className="panel-heading"><div><div className="panel-title-line"><h2>{groupNames[group] ?? group}</h2><span className="count-pill">{settings.filter((setting) => setting.group === group).length}</span></div><p>Giá trị hiện tại và mặc định từ API.</p></div></div><div className="settings-list">{settings.filter((setting) => setting.group === group).map((setting) => { const value = drafts[setting.key] ?? String(setting.value); const dirty = value.trim() === "" || Number(value) !== setting.value; const bounds = settingBounds[setting.key] ?? { min: 0, max: 1000000 }; return <article className="setting-row" key={setting.key}><div className="setting-copy"><code>{setting.key}</code><b>{setting.description}</b><small>{setting.updatedAt ? `Cập nhật ${new Date(setting.updatedAt).toLocaleString("vi-VN")}${setting.updatedBy ? ` bởi ${setting.updatedBy.fullName}` : ""}` : "Đang dùng cấu hình mặc định"}</small></div><div className="setting-control"><label><span>Giá trị</span><input type="number" min={bounds.min} max={bounds.max} step="1" value={value} onChange={(event) => setDrafts((current) => ({ ...current, [setting.key]: event.target.value }))} aria-label={setting.description} /></label><small>Mặc định: {setting.defaultValue} · {bounds.min}–{bounds.max}</small></div><button type="button" className="setting-reset" title="Khôi phục mặc định" disabled={saving || setting.isDefault} onClick={() => void resetSetting(setting)}><RotateCcw size={14} />Mặc định</button>{dirty && <span className="setting-dirty">Chưa lưu</span>}</article>; })}{loading && <div className="empty-state">Đang tải cài đặt...</div>}{!loading && settings.filter((setting) => setting.group === group).length === 0 && <div className="empty-state">Chưa có cài đặt trong nhóm này.</div>}</div></section>)}</form>
  </div>}</WorkspacePageFrame>;
}
