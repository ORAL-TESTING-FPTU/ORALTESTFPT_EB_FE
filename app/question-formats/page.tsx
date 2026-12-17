"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Check, CircleAlert, FileQuestion, LoaderCircle, Search, ShieldCheck, ToggleLeft, ToggleRight, Wrench } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import { ApiError, apiFetch } from "@/lib/api";
import styles from "./MoodleQuestionTypes.module.css";

type CatalogRow = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  icon?: string | null;
  status: "ACTIVE" | "DISABLED";
  runtimeSupported: boolean;
  implementationKey: string | null;
  usageCount: number;
};

type CatalogResponse = { data: CatalogRow[]; total: number };

const statusOptions: DropdownOption[] = [
  { value: "", label: "Mọi trạng thái" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "DISABLED", label: "Đã tắt" },
];

export default function QuestionTypeManagementPage() {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<CatalogResponse>("/api/v1/question-type-catalog?limit=100");
      setCatalog(result.data);
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : "Không tải được danh mục Question Type.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCatalog(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  const visibleRows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return catalog.filter((row) => {
      const matchesQuery = !normalized || `${row.name} ${row.code} ${row.description ?? ""}`.toLocaleLowerCase().includes(normalized);
      const matchesStatus = !statusFilter || row.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [catalog, query, statusFilter]);

  const activeCount = catalog.filter((row) => row.status === "ACTIVE").length;
  const supportedCount = catalog.filter((row) => row.runtimeSupported).length;
  const inUseCount = catalog.filter((row) => row.usageCount > 0).length;

  async function toggleStatus(row: CatalogRow) {
    const nextStatus = row.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    if (nextStatus === "ACTIVE" && !row.runtimeSupported) return;
    if (nextStatus === "DISABLED" && row.usageCount > 0 && !window.confirm(`${row.name} đang được dùng trong ${row.usageCount} cấu hình. Tắt loại câu hỏi này sẽ ngăn tạo cấu hình mới; dữ liệu cũ vẫn được giữ. Tiếp tục?`)) return;
    setSavingId(row.id);
    setError("");
    try {
      await apiFetch(`/api/v1/question-type-catalog/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setCatalog((current) => current.map((item) => item.id === row.id ? { ...item, status: nextStatus } : item));
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : "Không cập nhật được trạng thái Question Type.");
    } finally {
      setSavingId(null);
    }
  }

  return <WorkspacePageFrame active="question-formats" title="Loại câu hỏi" scope="system" requireAdmin allowManager>{() => <div className={`content-wrap ${styles.page}`}>
    <header className={styles.header}>
      <div>
        <div className="eyebrow"><span className="eyebrow-dot" />QUẢN LÝ CÂU HỎI</div>
        <h1>Loại câu hỏi</h1>
        <p>Danh mục dạng câu hỏi chuẩn Moodle. Chỉ loại có bộ máy xử lý được hỗ trợ mới có thể bật để sử dụng.</p>
      </div>
    </header>

    <section className={styles.stats} aria-label="Thống kê Question Type">
      <Stat icon={<FileQuestion size={17} />} label="Tổng loại câu hỏi" value={catalog.length} />
      <Stat icon={<Check size={17} />} label="Đang hoạt động" value={activeCount} />
      <Stat icon={<Wrench size={17} />} label="Có bộ máy xử lý" value={supportedCount} />
      <Stat icon={<ShieldCheck size={17} />} label="Đang được sử dụng" value={inUseCount} />
    </section>

    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <label className={styles.search}><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên hoặc mã..." aria-label="Tìm Question Type" /></label>
        <DropdownSelect className="dropdown-field" ariaLabel="Lọc theo trạng thái" value={statusFilter} options={statusOptions} onChange={setStatusFilter} />
        {(query || statusFilter) && <button className={styles.clear} type="button" onClick={() => { setQuery(""); setStatusFilter(""); }}>Xóa lọc</button>}
      </div>

      {error && <div className={styles.error} role="alert"><CircleAlert size={16} /><span>{error}</span><button type="button" onClick={() => void loadCatalog()} disabled={loading}>Thử lại</button></div>}
      {loading ? <div className={styles.state}><LoaderCircle className={styles.spin} size={20} /><span>Đang tải danh mục...</span></div>
        : visibleRows.length === 0 ? <div className={styles.state}><FileQuestion size={24} /><b>{catalog.length ? "Không tìm thấy loại câu hỏi phù hợp" : "Danh mục hiện chưa có dữ liệu"}</b><span>{catalog.length ? "Thử đổi từ khóa hoặc bộ lọc." : "Kiểm tra seed Question Type Moodle trên máy chủ."}</span></div>
          : <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>Dạng câu hỏi</th><th>Mã</th><th>Bộ máy xử lý</th><th>Đang dùng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>{visibleRows.map((row) => <tr key={row.id}>
              <td><div className={styles.nameCell}><span className={styles.typeIcon}><FileQuestion size={16} /></span><div><b>{row.name}</b><small>{row.description || "Dạng câu hỏi trong bộ chuẩn Moodle."}</small></div></div></td>
              <td><code>{row.code}</code></td>
              <td>{row.runtimeSupported ? <span className={styles.runtime}><Wrench size={13} />{row.implementationKey}</span> : <span className={styles.unsupported}>Chưa được hỗ trợ</span>}</td>
              <td><span className={styles.usage}>{row.usageCount}</span></td>
              <td><span className={`${styles.status} ${row.status === "ACTIVE" ? styles.active : styles.disabled}`}><i />{row.status === "ACTIVE" ? "Đang hoạt động" : "Đã tắt"}</span></td>
              <td><button className={styles.toggle} type="button" disabled={savingId === row.id || (!row.runtimeSupported && row.status !== "ACTIVE")} onClick={() => void toggleStatus(row)} title={!row.runtimeSupported && row.status !== "ACTIVE" ? "Bộ máy xử lý chưa hỗ trợ loại này" : undefined} aria-label={`${row.status === "ACTIVE" ? "Tắt" : "Bật"} ${row.name}`}>
                {savingId === row.id ? <LoaderCircle className={styles.spin} size={15} /> : row.status === "ACTIVE" ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                {row.status === "ACTIVE" ? "Tắt" : "Bật"}
              </button></td>
            </tr>)}</tbody>
          </table></div>}
      <footer className={styles.footer}>Hiển thị {visibleRows.length} / {catalog.length} loại câu hỏi</footer>
    </section>
  </div>}</WorkspacePageFrame>;
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <div className={styles.stat}><span>{icon}</span><div><small>{label}</small><b>{value}</b></div></div>;
}
