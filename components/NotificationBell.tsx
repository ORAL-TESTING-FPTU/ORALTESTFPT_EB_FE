"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

type ActivityEntry = { id: number; action: string; actorEmail: string | null; entityType: string | null; entityId: string | null; createdAt: string };
type ActivityResponse = { data: ActivityEntry[] };

const actionLabels: Record<string, string> = {
  "auth.login": "Đăng nhập", "auth.login_failed": "Đăng nhập thất bại", "auth.logout": "Đăng xuất",
  "account.create": "Tạo tài khoản", "account.update": "Cập nhật tài khoản", "account.activate": "Kích hoạt tài khoản",
  "account.deactivate": "Khóa tài khoản", "account.reset_password": "Đặt lại mật khẩu", "account.unlock": "Gỡ khóa đăng nhập",
  "setting.update": "Cập nhật cài đặt", "setting.reset": "Khôi phục cài đặt", "activity.purge": "Dọn nhật ký",
};

function storageKey(email: string) { return `oralbank:activity-seen:${email.toLowerCase()}`; }

export default function NotificationBell({ role, email }: { role: string; email: string }) {
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [seenThrough, setSeenThrough] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({});
  const key = storageKey(email);

  const positionPopover = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportWidth = window.innerWidth;
    const width = Math.min(360, viewportWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, viewportWidth - width - 12));
    const top = rect.bottom + 8;
    setPopoverStyle({ left, top, width, maxHeight: Math.max(180, window.innerHeight - top - 16) });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<ActivityResponse>("/api/v1/activities?page=1&limit=8");
      setItems(result.data);
      setFailed(false);
      const stored = window.localStorage.getItem(key);
      const latestId = result.data.reduce((max, item) => Math.max(max, item.id), 0);
      if (stored === null) {
        window.localStorage.setItem(key, String(latestId));
        setSeenThrough(latestId);
      } else {
        setSeenThrough(Number(stored) || 0);
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    if (role !== "ADMIN") return;
    const initialLoad = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 60_000);
    return () => { window.clearTimeout(initialLoad); window.clearInterval(timer); };
  }, [load, role]);

  useEffect(() => {
    if (!open) return;
    const reposition = () => window.requestAnimationFrame(positionPopover);
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true); document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [open, positionPopover]);

  if (role !== "ADMIN") return null;
  const unread = items.filter((item) => item.id > seenThrough).length;
  function markRead() {
    const latestId = items.reduce((max, item) => Math.max(max, item.id), seenThrough);
    setSeenThrough(latestId);
    window.localStorage.setItem(key, String(latestId));
  }

  return <div className="notification-root" ref={rootRef}>
    <button ref={buttonRef} className="icon-button bell-button" aria-label={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"} aria-expanded={open} aria-haspopup="dialog" onClick={() => { const next = !open; if (next) { positionPopover(); markRead(); } setOpen(next); }}>
      <Bell size={18} />{unread > 0 && <i />}
    </button>
    {open && <section className="notification-popover" style={popoverStyle} role="dialog" aria-label="Thông báo quản trị">
      <header className="notification-heading"><div><b>Thông báo</b><span>{unread > 0 ? `${unread} mới` : "Sự kiện quản trị gần đây"}</span></div><button type="button" onClick={markRead} title="Đánh dấu đã đọc" aria-label="Đánh dấu đã đọc"><CheckCheck size={16} /></button></header>
      {loading && items.length === 0 ? <p className="notification-empty">Đang tải hoạt động...</p> : failed && items.length === 0 ? <p className="notification-empty">Không tải được thông báo. Hãy kiểm tra quyền ADMIN và kết nối backend.</p> : items.length === 0 ? <p className="notification-empty">Chưa có sự kiện quản trị.</p> : <ul className="notification-list">{items.map((item) => <li key={item.id}>
        <span className={`notification-dot ${item.id > seenThrough ? "is-unread" : ""}`} />
        <div><b>{actionLabels[item.action] ?? item.action}</b><span>{item.actorEmail ?? "Hệ thống"}{item.entityType ? ` · ${item.entityType}${item.entityId ? ` #${item.entityId}` : ""}` : ""}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</time></div>
      </li>)}</ul>}
      <Link className="notification-footer" href="/activity" onClick={() => setOpen(false)}>Xem toàn bộ nhật ký</Link>
    </section>}
  </div>;
}
