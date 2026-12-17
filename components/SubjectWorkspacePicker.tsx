"use client";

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
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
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
  getSubjectCategories,
  invalidateSubjectCategoryCache,
  readSubjectWorkspaceCookie,
  setSubjectWorkspaceCookie,
} from "@/lib/subject-workspace";
import { subjectCoverClass as coverClass } from "@/lib/subject-cover";
import type { Subject, SubjectCategory } from "@/lib/subjects";

type SortKey = "code" | "name" | "recent";
type ViewMode = "card" | "list";

const SORT_OPTIONS = [
  { value: "code", label: "Mã môn (A–Z)" },
  { value: "name", label: "Tên môn (A–Z)" },
  { value: "recent", label: "Cập nhật gần đây" },
];
const PAGE_SIZES = [12, 24, 48];

function safeWorkspaceDestination(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  try {
    const requested = new URL(value, "http://workspace.local");
    if (requested.origin !== "http://workspace.local" || ["/", "/workspace", "/login"].includes(requested.pathname)) return null;
    return `${requested.pathname}${requested.search}${requested.hash}`;
  } catch {
    return null;
  }
}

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
  const nextDestination = safeWorkspaceDestination(next);

  const [account, setAccount] = useState<SessionAccount | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [categories, setCategories] = useState<SubjectCategory[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  const [search, setSearch] = useState(() => params.get("q") ?? "");
  const [selectedCategoryId, setSelectedCategoryId] = useState(() => params.get("category") ?? "all");
  const [sort, setSort] = useState<SortKey>(() => parseSort(params.get("sort")));
  const [view, setView] = useState<ViewMode>(() => parseView(params.get("view")));
  const [pageSize, setPageSize] = useState(() => parsePageSize(params.get("size")));
  const [page, setPage] = useState(() => parsePage(params.get("page")));

  useEffect(() => {
    let active = true;

    Promise.all([getSessionAccount(), getActiveSubjects(), getSubjectCategories()])
      .then(([currentAccount, rows, categoryRows]) => {
        if (!active) return;

        const cookieId = readSubjectWorkspaceCookie();
        const cookieIsActive = rows.some(
          (subject) => String(subject.id) === cookieId,
        );

        setAccount(currentAccount);
        setSubjects(rows);
        setCategories(categoryRows);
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

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: subjects.length, unassigned: 0 };
    for (const subject of subjects) {
      if (subject.categoryId == null) counts.unassigned += 1;
      else counts[String(subject.categoryId)] = (counts[String(subject.categoryId)] ?? 0) + 1;
    }
    return counts;
  }, [subjects]);
  const categoryFilterOptions = useMemo(() => [
    { value: "all", label: `Tất cả môn học (${categoryCounts.all ?? 0})` },
    ...categories.filter((category) => category.isActive).map((category) => ({
      value: String(category.id),
      label: `${category.name} (${categoryCounts[String(category.id)] ?? 0})`,
    })),
    ...((categoryCounts.unassigned ?? 0) > 0 ? [{ value: "unassigned", label: `Chưa phân nhóm (${categoryCounts.unassigned})` }] : []),
  ], [categories, categoryCounts]);
  const activeCategoryId = categoryFilterOptions.some((option) => option.value === selectedCategoryId) ? selectedCategoryId : "all";

  const visibleSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = subjects.filter((subject) => {
      const matchesQuery = `${subject.code} ${subject.name} ${subject.description ?? ""}`.toLowerCase().includes(query);
      const matchesCategory = activeCategoryId === "all"
        || (activeCategoryId === "unassigned" ? subject.categoryId == null : String(subject.categoryId) === activeCategoryId);
      return matchesQuery && matchesCategory;
    });
    return [...matches].sort((a, b) => {
      if (sort === "recent") return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      if (sort === "name") return a.name.localeCompare(b.name, "vi");
      return a.code.localeCompare(b.code, "vi");
    });
  }, [subjects, search, activeCategoryId, sort]);

  const totalPages = Math.max(1, Math.ceil(visibleSubjects.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageSubjects = visibleSubjects.slice(pageStart, pageStart + pageSize);

  // Keep the browsing state in the URL so a refresh lands on the same page.
  useEffect(() => {
    const query = new URLSearchParams();
    if (nextDestination) query.set("next", nextDestination);
    if (search.trim()) query.set("q", search.trim());
    if (activeCategoryId !== "all") query.set("category", activeCategoryId);
    if (sort !== "code") query.set("sort", sort);
    if (view !== "card") query.set("view", view);
    if (pageSize !== PAGE_SIZES[0]) query.set("size", String(pageSize));
    if (currentPage > 1) query.set("page", String(currentPage));
    const target = `/${query.size ? `?${query}` : ""}`;
    if (window.location.pathname + window.location.search !== target) {
      router.replace(target, { scroll: false });
    }
  }, [nextDestination, search, activeCategoryId, sort, view, pageSize, currentPage, router]);

  function updateSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function selectCategory(categoryId: string) {
    setSelectedCategoryId(categoryId);
    setPage(1);
  }

  function updateSubject(saved: Subject) {
    setSubjects((current) => current.map((subject) => subject.id === saved.id ? saved : subject));
    setEditingSubject(null);
    setCreating(false);
    invalidateSubjectCategoryCache();
    void getActiveSubjects(true).then(setSubjects).catch(() => undefined);
    void getSubjectCategories().then(setCategories).catch(() => undefined);
    if (saved.isActive && !currentId) setCurrentId(null);
  }

  function chooseSubject(subject: Subject) {
    setSubjectWorkspaceCookie(subject.id);
    router.replace(nextDestination ?? "/overview");
    router.refresh();
  }

  function goToPage(target: number) {
    setPage(Math.min(Math.max(1, target), totalPages));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function logout() {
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
    }
  }

  function renderMeta(subject: Subject) {
    return (
      <span className="subject-browser-meta">
        <span title="CLO">
          <Boxes size={13} /> {subject._count?.topics ?? 0} CLO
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
      <div key={subject.id} className="subject-browser-card-shell">
      <button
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
      {(account?.role === "ADMIN" || account?.role === "MANAGER") && <button type="button" className="subject-browser-edit" onClick={() => setEditingSubject(subject)} aria-label={`Chỉnh sửa ${subject.name}`} title="Chỉnh sửa môn học"><Pencil size={14} /></button>}
      </div>
    );
  }

  function renderRow(subject: Subject) {
    const selected = String(subject.id) === currentId;
    return (
      <div key={subject.id} className="subject-browser-row-shell">
      <button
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
      {(account?.role === "ADMIN" || account?.role === "MANAGER") && <button type="button" className="subject-browser-edit subject-browser-row-edit" onClick={() => setEditingSubject(subject)} aria-label={`Chỉnh sửa ${subject.name}`} title="Chỉnh sửa môn học"><Pencil size={14} /></button>}
      </div>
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
    <div className="app-shell subject-browser-app-shell">
      {account && account.role !== "LECTURER" && <WorkspaceSidebar
        account={account}
        active="overview"
        scope="system"
        onLogout={() => void logout()}
      />}
      <main className="main-area">
      <header className="topbar">
        <div className="breadcrumbs"><span>Trung tâm ORAL</span><ChevronRight size={14} /><b>Chọn môn học</b></div>
      </header>
      <div className="subject-browser-container">
        <div className="subject-browser-heading">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            TRUNG TÂM ORAL
          </div>
          <h1>Chọn không gian làm việc</h1>
          <p>Quản trị toàn hệ thống hoặc chọn môn học để tiếp tục làm việc.</p>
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
            <div className="subject-browser-category-select">
              <DropdownSelect
                ariaLabel="Lọc theo nhóm môn học"
                value={activeCategoryId}
                options={categoryFilterOptions}
                onChange={selectCategory}
              />
            </div>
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
          categories={categories}
          defaultCategoryId={activeCategoryId !== "all" && activeCategoryId !== "unassigned" ? Number(activeCategoryId) : null}
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            updateSubject(saved);
            if (saved.isActive && !subjects.some((subject) => subject.id === saved.id)) chooseSubject(saved);
          }}
        />
      )}
      {editingSubject && <SubjectFormModal subject={editingSubject} categories={categories} onClose={() => setEditingSubject(null)} onSaved={updateSubject} />}
      </main>
    </div>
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
