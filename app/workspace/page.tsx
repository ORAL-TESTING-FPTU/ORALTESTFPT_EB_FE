"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { BookOpenCheck, LogOut, Search } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import {
  clearSessionAccount,
  getSessionAccount,
  type SessionAccount,
} from "@/lib/session";
import {
  clearSubjectWorkspaceCookie,
  getActiveSubjects,
  readSubjectWorkspaceCookie,
  setSubjectWorkspaceCookie,
} from "@/lib/subject-workspace";
import type { Subject } from "@/lib/subjects";

function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

function WorkspacePicker() {
  const router = useRouter();
  const params = useSearchParams();
  const [account, setAccount] = useState<SessionAccount | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([getSessionAccount(), getActiveSubjects()])
      .then(([currentAccount, rows]) => {
        if (!active) return;

        const cookieId = readSubjectWorkspaceCookie();
        const cookieIsActive = rows.some(
          (subject) => String(subject.id) === cookieId,
        );

        setAccount(currentAccount);
        setSubjects(rows);
        setCurrentId(cookieIsActive ? cookieId : null);

        if (cookieId && !cookieIsActive) {
          clearSubjectWorkspaceCookie();
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;

        if (cause instanceof ApiError && cause.status === 401) {
          router.replace("/login");
        } else {
          setError(
            cause instanceof Error
              ? cause.message
              : "Không tải được không gian môn học.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const filteredSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    return subjects.filter((subject) =>
      `${subject.code} ${subject.name} ${subject.description ?? ""}`
        .toLowerCase()
        .includes(query),
    );
  }, [subjects, search]);

  function chooseSubject(subject: Subject) {
    setSubjectWorkspaceCookie(subject.id);
    router.replace(safeNext(params.get("next")));
    router.refresh();
  }

  async function logout() {
    setLoggingOut(true);
    setError("");

    try {
      await apiFetch<void>("/api/session/logout", { method: "POST" });
      clearSubjectWorkspaceCookie();
      clearSessionAccount();
      router.replace("/login");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể đăng xuất.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="login-page workspace-picker-page">
      <section className="workspace-picker-card" aria-labelledby="workspace-title">
        <div className="login-brand">
          <Image
            src="/fpt-education-university.webp"
            alt="FPT Education · FPT University"
            width={240}
            height={96}
            priority
          />
        </div>

        <div className="login-eyebrow">
          <BookOpenCheck size={14} /> ORAL EXAM WORKSPACE
        </div>
        <h1 id="workspace-title">Chọn không gian môn học</h1>
        <p className="login-intro">
          {account
            ? `Xin chào ${account.fullName}, hãy chọn môn học bạn muốn làm việc.`
            : "Chọn môn học để tiếp tục."}
        </p>

        {subjects.length > 4 && (
          <label className="workspace-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm mã môn hoặc tên môn..."
              aria-label="Tìm môn học"
            />
          </label>
        )}

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="empty-state" role="status">
            Đang tải danh sách môn học...
          </div>
        ) : subjects.length === 0 ? (
          <div className="workspace-empty">
            <b>Chưa có môn học đang hoạt động</b>
            {account?.role === "ADMIN" ? (
              <Link className="primary-button" href="/subjects">
                Tạo môn học
              </Link>
            ) : (
              <p>Vui lòng liên hệ quản trị viên để tạo hoặc kích hoạt môn học.</p>
            )}
          </div>
        ) : filteredSubjects.length === 0 ? (
          <div className="empty-state">Không tìm thấy môn học phù hợp.</div>
        ) : (
          <div className="workspace-subject-list">
            {filteredSubjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                className={`workspace-subject-card ${String(subject.id) === currentId ? "selected" : ""}`}
                onClick={() => chooseSubject(subject)}
              >
                <span className="workspace-subject-code">{subject.code}</span>
                <span className="workspace-subject-copy">
                  <b>{subject.name}</b>
                  <small>{subject.description || "Không có mô tả."}</small>
                </span>
                <span className="workspace-subject-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="workspace-picker-footer">
          <span>{`Đã đăng nhập với ${account?.email ?? "tài khoản OralBank"}`}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => void logout()}
            disabled={loggingOut}
          >
            <LogOut size={14} />
            {loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </div>
      </section>
    </main>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <main className="workspace-route-loading">
          Đang tải không gian môn học...
        </main>
      }
    >
      <WorkspacePicker />
    </Suspense>
  );
}
