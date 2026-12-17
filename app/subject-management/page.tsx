"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, CheckCircle2, FolderTree, Plus } from "lucide-react";
import SubjectCategoryManagerModal from "@/components/SubjectCategoryManagerModal";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError } from "@/lib/api";
import { getSubjectCategories } from "@/lib/subject-workspace";
import type { SubjectCategory } from "@/lib/subjects";

function messageFor(error: unknown) {
  return error instanceof ApiError || error instanceof Error ? error.message : "Không tải được nhóm môn học.";
}

function SubjectManagementContent() {
  const [categories, setCategories] = useState<SubjectCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [managerOpen, setManagerOpen] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setCategories(await getSubjectCategories(true));
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCategoriesChanged = useCallback(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadCategories(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCategories]);

  const activeCategoryCount = categories.filter((category) => category.isActive).length;
  const assignedSubjectCount = categories.reduce((total, category) => total + (category._count?.subjects ?? 0), 0);

  return (
    <div className="content-wrap subject-management-content">
      <header className="page-header subject-management-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" />DANH MỤC ĐÀO TẠO</div>
          <h1>Quản lý môn học</h1>
          <p>Tổ chức môn học theo lĩnh vực và quản lý các nhóm phân loại.</p>
        </div>
        <button type="button" className="primary-button" onClick={() => setManagerOpen(true)}><Plus size={15} /> Quản lý nhóm</button>
      </header>

      <section className="subject-management-stats" aria-label="Thống kê nhóm môn học">
        <article><span className="subject-management-stat-icon"><FolderTree size={16} /></span><div><small>Tổng số nhóm</small><b>{loading ? "—" : categories.length}</b></div></article>
        <article><span className="subject-management-stat-icon"><CheckCircle2 size={16} /></span><div><small>Đang hoạt động</small><b>{loading ? "—" : activeCategoryCount}</b></div></article>
        <article><span className="subject-management-stat-icon"><BookOpen size={16} /></span><div><small>Môn đã phân nhóm</small><b>{loading ? "—" : assignedSubjectCount}</b></div></article>
      </section>

      <section className="management-panel subject-management-panel">
        <div className="panel-heading">
          <div>
            <h2>Nhóm môn học</h2>
            <p>Nhóm giúp tổ chức danh sách môn học; mỗi môn có thể thuộc một nhóm.</p>
          </div>
          <span className="count-pill">{categories.length}</span>
        </div>

        {error && <div className="api-error" role="alert">{error}<button type="button" className="secondary-button" onClick={() => void loadCategories()}>Thử lại</button></div>}
        {loading ? <div className="empty-state">Đang tải nhóm môn học…</div> : categories.length === 0 ? (
          <div className="empty-state subject-management-empty"><FolderTree size={25} /><b>Chưa có nhóm môn học</b><span>Tạo nhóm đầu tiên để phân loại các môn học.</span><button type="button" className="primary-button" onClick={() => setManagerOpen(true)}><Plus size={14} /> Tạo nhóm</button></div>
        ) : (
          <div className="table-scroll subject-management-table-wrap">
            <table className="management-table subject-management-table">
              <thead><tr><th>Mã nhóm</th><th>Tên nhóm</th><th>Mô tả</th><th>Môn học</th><th>Trạng thái</th></tr></thead>
              <tbody>{categories.map((category) => (
                <tr className={category.isActive ? "" : "archived"} key={category.id}>
                  <td><code>{category.code}</code></td>
                  <td className="subject-management-name">{category.name}</td>
                  <td className="subject-management-description">{category.description || "Chưa có mô tả"}</td>
                  <td><span className="subject-management-subject-count">{category._count?.subjects ?? 0}</span></td>
                  <td><span className={`subject-category-status ${category.isActive ? "active" : "inactive"}`}>{category.isActive ? "Đang hoạt động" : "Đã lưu trữ"}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      {managerOpen && <SubjectCategoryManagerModal onClose={() => setManagerOpen(false)} onChanged={handleCategoriesChanged} />}
    </div>
  );
}

export default function SubjectManagementPage() {
  return <WorkspacePageFrame active="subjects" title="Quản lý môn học" scope="system" requireAdmin allowManager>{() => <SubjectManagementContent />}</WorkspacePageFrame>;
}
