"use client";

import Image from "next/image";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Mail, Sparkles } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { clearSessionAccount, getSessionAccount } from "@/lib/session";

type QuickRole = "ADMIN" | "MANAGER" | "LECTURER";
const quickRoles: QuickRole[] = ["ADMIN", "MANAGER", "LECTURER"];
const quickRoleLabels: Record<QuickRole, string> = { ADMIN: "Quản trị viên", MANAGER: "Quản lý", LECTURER: "Giảng viên" };
type GoogleCredentialResponse = { credential: string };

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; hd?: string; callback: (response: GoogleCredentialResponse) => void }) => void;
          renderButton: (element: HTMLElement, options: { type: "standard"; theme: "outline"; size: "large"; width: number; text: "signin_with"; shape: "rectangular"; logo_alignment: "left"; locale: "vi" }) => void;
        };
      };
    };
  }
}

export default function LoginPage() {
  const router = useRouter();
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const googleAllowedDomain = process.env.NEXT_PUBLIC_GOOGLE_ALLOWED_DOMAIN?.trim() || "hyperdatalab.org";
  const showQuickLogin = process.env.NODE_ENV === "development";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [quickLogging, setQuickLogging] = useState<QuickRole | null>(null);
  const [quickLoginAvailability, setQuickLoginAvailability] = useState<Record<QuickRole, boolean> | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [error, setError] = useState("");

  const googleLogin = useCallback(async (credential: string) => {
    setGoogleLoading(true);
    setError("");
    try {
      const response = await fetch("/api/session/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential }) });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        const errorMessage = payload?.error === "Google account is not authorized"
          ? "Tài khoản Google này chưa được cấp quyền truy cập OralBank. Vui lòng liên hệ quản trị viên."
          : payload?.error ?? "Đăng nhập bằng Google chưa thành công. Vui lòng thử lại.";
        throw new Error(errorMessage);
      }
      clearSessionAccount();
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối đến máy chủ đăng nhập.");
    } finally {
      setGoogleLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    getSessionAccount()
      .then(() => { if (active) router.replace("/"); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!googleClientId || !googleScriptReady || !googleButtonRef.current || !window.google) return;
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      hd: googleAllowedDomain,
      callback: ({ credential }) => { void googleLogin(credential); },
    });
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "rectangular",
      logo_alignment: "left",
      locale: "vi",
      width: Math.max(220, Math.floor(googleButtonRef.current.clientWidth)),
    });
  }, [googleAllowedDomain, googleClientId, googleLogin, googleScriptReady]);

  useEffect(() => {
    if (!showQuickLogin) return;
    let active = true;
    fetch("/api/session/quick-login", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không kiểm tra được cấu hình đăng nhập nhanh.");
        return response.json() as Promise<Record<QuickRole, boolean>>;
      })
      .then((availability) => { if (active) setQuickLoginAvailability(availability); })
      .catch(() => { if (active) setQuickLoginAvailability({ ADMIN: false, MANAGER: false, LECTURER: false }); });
    return () => { active = false; };
  }, [showQuickLogin]);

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

  async function quickLogin(role: QuickRole) {
    setQuickLogging(role);
    setError("");
    try {
      const response = await fetch("/api/session/quick-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        const message = response.status === 401
          ? "Tài khoản đăng nhập nhanh bị backend từ chối. Kiểm tra lại email và mật khẩu preset với tài khoản đã cấu hình."
          : payload?.error ?? "Không thể đăng nhập nhanh với role này.";
        throw new Error(message);
      }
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
        {googleClientId && <>
          <Script src="https://accounts.google.com/gsi/client?hl=vi" strategy="afterInteractive" onLoad={() => setGoogleScriptReady(true)} />
          <div className="google-login">
            <div ref={googleButtonRef} className="google-login-button" aria-label="Đăng nhập bằng Google" />
            {googleLoading && <span className="google-login-status" role="status">Đang xác thực bằng Google...</span>}
          </div>
          <div className="login-divider"><span>hoặc đăng nhập bằng email và mật khẩu</span></div>
        </>}
        {showQuickLogin && <div className="quick-login">
          <span className="quick-login-label">Đăng nhập nhanh</span>
          <div className="quick-login-options">
            {quickRoles.map((role) => (
              <button key={role} type="button" className="quick-role" onClick={() => void quickLogin(role)} disabled={quickLogging !== null || loading || quickLoginAvailability?.[role] !== true} title={quickLoginAvailability?.[role] === false ? `Chưa cấu hình tài khoản ${role} trong môi trường dev` : undefined}><span className={`quick-role-avatar ${role.toLowerCase()}`}>{role[0]}</span><span><b>{quickLogging === role ? "Đang đăng nhập..." : quickRoleLabels[role]}</b><small>{quickLogging === role ? "Vui lòng đợi" : quickLoginAvailability?.[role] === false ? "Chưa cấu hình" : role}</small></span></button>
            ))}
          </div>
          <p className="quick-login-hint">Preset chỉ dùng trong dev; role chưa cấu hình sẽ bị khóa. Backend vẫn xác thực tài khoản.</p>
        </div>}
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="email">Email</label>
          <div className="login-input-wrap"><Mail size={17} /><input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@fpt.edu.vn" /></div>
          <label htmlFor="password">Mật khẩu</label>
          <div className="login-input-wrap"><LockKeyhole size={17} /><input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" /><button className="password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="login-submit" type="submit" disabled={loading || googleLoading}>{loading ? "Đang xác thực..." : "Đăng nhập"}</button>
        </form>
        <div className="login-footer"><span /> OralBank · Không gian học thuật <span /></div>
      </section>
    </main>
  );
}
