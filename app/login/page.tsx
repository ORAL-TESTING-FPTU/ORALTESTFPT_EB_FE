"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Mail, Sparkles } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { clearSessionAccount, getSessionAccount } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const showQuickLogin = process.env.NODE_ENV === "development";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [quickLogging, setQuickLogging] = useState<"ADMIN" | "MANAGER" | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getSessionAccount()
      .then(() => { if (active) router.replace("/"); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/session/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Đăng nhập chưa thành công. Vui lòng thử lại.");
      clearSessionAccount();
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối máy chủ đăng nhập.");
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(role: "ADMIN" | "MANAGER") {
    setQuickLogging(role);
    setError("");
    try {
      const response = await fetch("/api/session/quick-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Không thể đăng nhập nhanh với role này.");
      clearSessionAccount();
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối máy chủ đăng nhập.");
    } finally {
      setQuickLogging(null);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand"><Image src="/fpt-education-university.webp" alt="FPT Education · FPT University" width={240} height={96} priority /></div>
        <div className="login-eyebrow"><Sparkles size={14} /> ORAL EXAM WORKSPACE</div>
        <h1 id="login-title">Đăng nhập OralBank</h1>
        <p className="login-intro">Sử dụng tài khoản được cấp để quản lý kho câu hỏi và đề thi.</p>
        {showQuickLogin && <div className="quick-login">
          <span className="quick-login-label">Đăng nhập nhanh</span>
          <div className="quick-login-options">
            {(["ADMIN", "MANAGER"] as const).map((role) => (
              <button key={role} type="button" className="quick-role" onClick={() => void quickLogin(role)} disabled={quickLogging !== null || loading}><span className={`quick-role-avatar ${role.toLowerCase()}`}>{role === "ADMIN" ? "A" : "M"}</span><span><b>{quickLogging === role ? "Đang đăng nhập..." : role === "ADMIN" ? "Quản trị viên" : "Quản lý"}</b><small>{quickLogging === role ? "Vui lòng đợi" : role}</small></span></button>
            ))}
          </div>
          <p className="quick-login-hint">Chỉ dùng trong dev; BE vẫn xác thực tài khoản đã cấu hình.</p>
        </div>}
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="email">Email</label>
          <div className="login-input-wrap"><Mail size={17} /><input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@fpt.edu.vn" /></div>
          <label htmlFor="password">Mật khẩu</label>
          <div className="login-input-wrap"><LockKeyhole size={17} /><input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" /><button className="password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="login-submit" type="submit" disabled={loading}>{loading ? "Đang xác thực..." : "Đăng nhập"}</button>
        </form>
        <div className="login-footer"><span /> OralBank · PEN401 Academic Workspace <span /></div>
      </section>
    </main>
  );
}
