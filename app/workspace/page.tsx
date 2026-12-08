"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LayoutGrid,
  List,
  LogOut,
  Plus,
  Search,
  X,
} from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import SubjectFormModal from "@/components/SubjectFormModal";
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
import { subjectCoverClass as coverClass } from "@/lib/subject-cover";
import type { Subject } from "@/lib/subjects";

type SortKey = "code" | "name" | "recent";
type ViewMode = "card" | "list";

const SORT_OPTIONS = [
  { value: "code", label: "Mã môn (A–Z)" },
  { value: "name", label: "Tên môn (A–Z)" },
  { value: "recent", label: "Cập nhật gần đây" },
];
const PAGE_SIZES = [12, 24, 48];

function parseSort(value: string | null): SortKey {
  return value === "name" || value === "recent" ? value : "code";
}

function parseView(value: string | null): ViewMode {
  return value === "list" ? "list" : "card";
}

function parsePageSize(value: string | null) {
  const size = Number(value);
  return PAGE_SIZES.includes(size) ? size : PAGE_SIZES[0];
}

function parsePage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Page numbers with ellipsis gaps, e.g. [1, "gap", 4, 5, 6, "gap", 12]. */
function pageItems(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const items: Array<number | "gap"> = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) items.push("gap");
    items.push(page);
  });
  return items;
}

function WorkspacePicker() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");

  const [account, setAccount] = useState<SessionAccount | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [creating, setCreating] = useState(false);

  const [search, setSearch] = useState(() => params.get("q") ?? "");
  const [sort, setSort] = useState<SortKey>(() => parseSort(params.get("sort")));
  const [view, setView] = useState<ViewMode>(() => parseView(params.get("view")));
  const [pageSize, setPageSize] = useState(() => parsePageSize(params.get("size")));
  const [page, setPage] = useState(() => parsePage(params.get("page")));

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

  const visibleSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = subjects.filter((subject) =>
      `${subject.code} ${subject.name} ${subject.description ?? ""}`
        .toLowerCase()
        .includes(query),
    );
    return [...matches].sort((a, b) => {
      if (sort === "recent") return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      if (sort === "name") return a.name.localeCompare(b.name, "vi");
      return a.code.localeCompare(b.code, "vi");
    });
  }, [subjects, search, sort]);

  const totalPages = Math.max(1, Math.ceil(visibleSubjects.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageSubjects = visibleSubjects.slice(pageStart, pageStart + pageSize);

  // Keep the browsing state in the URL so a refresh lands on the same page.
  useEffect(() => {
    const query = new URLSearchParams();
    if (next) query.set("next", next);
    if (search.trim()) query.set("q", search.trim());
    if (sort !== "code") query.set("sort", sort);
    if (view !== "card") query.set("view", view);
    if (pageSize !== PAGE_SIZES[0]) query.set("size", String(pageSize));
    if (currentPage > 1) query.set("page", String(currentPage));
    const target = `/workspace${query.size ? `?${query}` : ""}`;
    if (window.location.pathname + window.location.search !== target) {
      router.replace(target, { scroll: false });
    }
  }, [next, search, sort, view, pageSize, currentPage, router]);

  function updateSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function chooseSubject(subject: Subject) {
    setSubjectWorkspaceCookie(subject.id);
    router.replace("/");
    router.refresh();
  }

  function goToPage(target: number) {
    setPage(Math.min(Math.max(1, target), totalPages));
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  const initials =
    account?.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U";

  function renderMeta(subject: Subject) {
    return (
      <span className="subject-browser-meta">
        <span title="Chủ đề">
          <Boxes size={13} /> {subject._count?.topics ?? 0} chủ đề
        </span>
        <span title="Unit">
          <BookOpenCheck size={13} /> {subject._count?.units ?? 0} unit
        </span>
        <span title="Bộ đề">
          <ClipboardList size={13} /> {subject._count?.examForms ?? 0} bộ đề
        </span>
      </span>
    );
  }

  function renderCard(subject: Subject) {
    const selected = String(subject.id) === currentId;
    return (
      <button
        key={subject.id}
        type="button"
        className={`subject-browser-card ${selected ? "selected" : ""}`}
        onClick={() => chooseSubject(subject)}
        aria-label={`Vào không gian ${subject.code} – ${subject.name}`}
      >
        <span className={coverClass(subject.code)} aria-hidden="true">
          <span className="subject-cover-code">{subject.code}</span>
          {selected && <span className="subject-cover-current">Đang chọn</span>}
        </span>
        <span className="subject-browser-body">
          <b>{subject.name}</b>
          <small>{subject.description}</small>
          {renderMeta(subject)}
        </span>
      </button>
    );
  }

  function renderRow(subject: Subject) {
    const selected = String(subject.id) === currentId;
    return (
      <button
        key={subject.id}
        type="button"
        className={`subject-browser-row ${selected ? "selected" : ""}`}
        onClick={() => chooseSubject(subject)}
        aria-label={`Vào không gian ${subject.code} – ${subject.name}`}
      >
        <span className={`${coverClass(subject.code)} subject-row-swatch`} aria-hidden="true" />
        <span className="subject-row-code">{subject.code}</span>
        <span className="subject-row-copy">
          <b>{subject.name}</b>
          <small>{subject.description}</small>
        </span>
        {renderMeta(subject)}
        {selected ? (
          <span className="subject-row-current">Đang chọn</span>
        ) : (
          <ArrowRight className="subject-row-arrow" size={16} aria-hidden="true" />
        )}
      </button>
    );
  }

  function renderContent() {
    if (loading) {
      return (
        <div className={view === "card" ? "subject-browser-grid" : "subject-browser-list"} aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index} className={`subject-browser-skeleton ${view}`} />
          ))}
        </div>
      );
    }

    if (subjects.length === 0) {
      return (
        <div className="subject-browser-empty">
          <BookOpenCheck size={28} />
          <b>Chưa có môn học đang hoạt động</b>
          {account?.role === "ADMIN" ? (
            <button type="button" className="primary-button" onClick={() => setCreating(true)}>
              <Plus size={15} />
              Tạo môn học
            </button>
          ) : (
            <p>Vui lòng liên hệ quản trị viên để tạo hoặc kích hoạt môn học.</p>
          )}
        </div>
      );
    }

    if (visibleSubjects.length === 0) {
      return (
        <div className="subject-browser-empty">
          <Search size={26} />
          <b>Không tìm thấy môn học phù hợp</b>
          <p>Không có môn nào khớp với “{search.trim()}”.</p>
          <button type="button" className="secondary-button" onClick={() => updateSearch("")}>
            Xóa tìm kiếm
          </button>
        </div>
      );
    }

    return view === "card" ? (
      <div className="subject-browser-grid">{pageSubjects.map(renderCard)}</div>
    ) : (
      <div className="subject-browser-list">{pageSubjects.map(renderRow)}</div>
    );
  }

  return (
    <main className="subject-browser-page">
      <header className="subject-browser-topbar">
        <Link className="subject-browser-logo-link" href="/workspace" aria-label="Về trang chọn môn học">
          <Image
            className="subject-browser-logo"
            src="/fpt-education-university.webp"
            alt="FPT Education · FPT University"
            width={240}
            height={96}
            priority
          />
        </Link>
        <div className="subject-browser-account">
          <span className="profile-avatar">{initials}</span>
          <span className="subject-browser-account-copy">
            <b>{account?.fullName ?? "Tài khoản"}</b>
            <small>{account?.email ?? "OralBank"}</small>
          </span>
          <button
            type="button"
            className="profile-logout"
            onClick={() => void logout()}
            disabled={loggingOut}
            aria-label="Đăng xuất"
            title="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <div className="subject-browser-container">
        <div className="subject-browser-heading">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            KHÔNG GIAN MÔN HỌC
          </div>
          <h1>Chọn không gian làm việc</h1>
        </div>

        <section className="subject-browser-panel" aria-labelledby="subject-browser-title">
          <div className="subject-browser-panel-head">
            <h2 id="subject-browser-title">
              Danh sách môn học
              <span className="count-pill">{visibleSubjects.length}</span>
            </h2>
            {account?.role === "ADMIN" && subjects.length > 0 && (
              <button type="button" className="primary-button" onClick={() => setCreating(true)}>
                <Plus size={15} />
                Thêm môn học
              </button>
            )}
          </div>

          <div className="subject-browser-toolbar">
            <label className="table-search subject-browser-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => updateSearch(event.target.value)}
                placeholder="Tìm theo mã, tên hoặc mô tả..."
                aria-label="Tìm môn học"
              />
              {search && (
                <button type="button" onClick={() => updateSearch("")} aria-label="Xóa tìm kiếm">
                  <X size={14} />
                </button>
              )}
            </label>
            <DropdownSelect
              className="subject-browser-sort"
              ariaLabel="Sắp xếp môn học"
              value={sort}
              options={SORT_OPTIONS}
              onChange={(value) => {
                setSort(parseSort(value));
                setPage(1);
              }}
            />
            <div className="subject-view-toggle" role="group" aria-label="Kiểu hiển thị">
              <button
                type="button"
                className={view === "card" ? "active" : ""}
                aria-pressed={view === "card"}
                onClick={() => setView("card")}
                title="Dạng thẻ"
              >
                <LayoutGrid size={15} /> Thẻ
              </button>
              <button
                type="button"
                className={view === "list" ? "active" : ""}
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
                title="Dạng danh sách"
              >
                <List size={15} /> Danh sách
              </button>
            </div>
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          {renderContent()}

          {!loading && visibleSubjects.length > 0 && (
            <footer className="subject-browser-pager">
              <span className="subject-pager-summary">
                Hiển thị {pageStart + 1}–{pageStart + pageSubjects.length} / {visibleSubjects.length} môn
              </span>
              <nav className="subject-pager-pages" aria-label="Phân trang môn học">
                <button
                  type="button"
                  onClick={() => goToPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  aria-label="Trang trước"
                >
                  <ChevronLeft size={15} />
                </button>
                {pageItems(currentPage, totalPages).map((item, index) =>
                  item === "gap" ? (
                    <span key={`gap-${index}`} className="subject-pager-gap">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      className={item === currentPage ? "active" : ""}
                      aria-current={item === currentPage ? "page" : undefined}
                      onClick={() => goToPage(item)}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => goToPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  aria-label="Trang sau"
                >
                  <ChevronRight size={15} />
                </button>
              </nav>
              <label className="subject-pager-size">
                <span>Mỗi trang</span>
                <DropdownSelect
                  ariaLabel="Số môn mỗi trang"
                  value={String(pageSize)}
                  options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
                  onChange={(value) => {
                    setPageSize(parsePageSize(value));
                    setPage(1);
                  }}
                />
              </label>
            </footer>
          )}
        </section>
      </div>
      {creating && (
        <SubjectFormModal
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            setCreating(false);
            if (saved.isActive) chooseSubject(saved);
          }}
        />
      )}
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
