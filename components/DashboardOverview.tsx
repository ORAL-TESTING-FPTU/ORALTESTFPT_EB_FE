"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Boxes, ClipboardList, FileQuestion, RefreshCw } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { skillLabels, type DashboardSummary, type QuestionSkill } from "@/lib/dashboard";
import styles from "@/app/overview.module.css";

const formatNumber = new Intl.NumberFormat("vi-VN");
const skillOrder: QuestionSkill[] = ["READING", "LISTENING", "INTEGRATED", "VOCABULARY", "GRAMMAR", "WRITING", "SPEAKING"];

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(date);
}

function messageFor(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Không tải được dữ liệu tổng quan.";
}

export default function DashboardOverview({ fullName }: { fullName: string }) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardSummary>("/api/v1/dashboard/summary")
      .then((data) => { if (active) setSummary(data); })
      .catch((cause: unknown) => { if (active) setError(messageFor(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const counts = summary?.counts;
  const maxSkillCount = Math.max(1, ...(summary?.questionBySkill.map((item) => item.count) ?? [0]));
  const reload = () => {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  };

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" />PEN401 <span className="eyebrow-separator">/</span> WORKSPACE</div>
          <h1>Chào {fullName || "bạn"}, hôm nay mình quản lý gì?</h1>
          <p>Tình hình kho đề và nội dung học tập được cập nhật trực tiếp từ backend.</p>
        </div>
        <button className="secondary-button" type="button" onClick={reload} disabled={loading}>
          <RefreshCw size={14} className={loading ? styles.spinning : ""} /> Làm mới
        </button>
      </div>

      {error && <div className="api-error" role="alert">{error}</div>}

      <section className={styles.stats} aria-label="Tổng quan kho đề">
        <article className="stat-card">
          <div className="stat-top"><span>Tổng câu hỏi</span><span className="stat-icon violet"><FileQuestion size={17} /></span></div>
          <div className="stat-value">{loading ? "—" : formatNumber.format(counts?.questions ?? 0)}<span className="stat-unit">câu</span></div>
          <div className="stat-foot">Trong toàn bộ ngân hàng</div>
        </article>
        <article className="stat-card">
          <div className="stat-top"><span>Bộ đề</span><span className="stat-icon blue"><ClipboardList size={17} /></span></div>
          <div className="stat-value">{loading ? "—" : formatNumber.format(counts?.examForms ?? 0)}<span className="stat-unit">bộ</span></div>
          <div className="stat-foot">Mẫu đề trên backend</div>
        </article>
        <article className="stat-card">
          <div className="stat-top"><span>Chủ đề</span><span className="stat-icon mint"><Boxes size={17} /></span></div>
          <div className="stat-value">{loading ? "—" : formatNumber.format(counts?.topics ?? 0)}<span className="stat-unit">chủ đề</span></div>
          <div className="stat-foot">{loading ? "Đang tải..." : `${formatNumber.format(counts?.activeTopics ?? 0)} đang hoạt động`}</div>
        </article>
        <article className="stat-card">
          <div className="stat-top"><span>Đơn vị học tập</span><span className="stat-icon amber"><BookOpen size={17} /></span></div>
          <div className="stat-value">{loading ? "—" : formatNumber.format(counts?.units ?? 0)}<span className="stat-unit">Unit</span></div>
          <div className="stat-foot">{loading ? "Đang tải..." : `${formatNumber.format(counts?.unassignedUnits ?? 0)} chưa gán chủ đề`}</div>
        </article>
      </section>

      <section className={styles.contentGrid}>
        <article className={`panel ${styles.panel}`}>
          <div className="panel-heading">
            <div><h2>Phân bố theo kỹ năng</h2><p>Số câu hỏi hiện có trong kho đề</p></div>
            <span className={styles.totalBadge}>{loading ? "—" : formatNumber.format(counts?.questions ?? 0)} câu</span>
          </div>
          <div className={styles.skillList}>
            {skillOrder.map((skill) => {
              const amount = summary?.questionBySkill.find((item) => item.skillTag === skill)?.count ?? 0;
              return (
                <div className={styles.skillRow} key={skill}>
                  <div className={styles.skillMeta}><span>{skillLabels[skill]}</span><b>{loading ? "—" : formatNumber.format(amount)}</b></div>
                  <div className={styles.track}><span style={{ width: loading ? "0%" : `${Math.max(amount > 0 ? 4 : 0, amount / maxSkillCount * 100)}%` }} /></div>
                </div>
              );
            })}
            {!loading && (counts?.questions ?? 0) === 0 && <p className={styles.emptyHint}>Chưa có câu hỏi để thống kê. Hãy thêm nội dung vào kho đề.</p>}
          </div>
        </article>

        <article className={`panel ${styles.panel}`}>
          <div className="panel-heading">
            <div><h2>Bộ đề cập nhật gần đây</h2><p>Các mẫu đề được chỉnh sửa mới nhất</p></div>
            <Link className={styles.textLink} href="/exam-forms">Tất cả <ArrowRight size={13} /></Link>
          </div>
          <div className={styles.recentList}>
            {loading && <div className={styles.emptyHint}>Đang tải bộ đề...</div>}
            {!loading && summary?.recentExamForms.map((form) => (
              <Link className={styles.recentItem} href="/exam-forms" key={form.id}>
                <span className={styles.formIcon}><ClipboardList size={16} /></span>
                <span className={styles.formCopy}><b>{form.title}</b><small>{form.courseCode} · {form.formNo}</small></span>
                <time>{formatDate(form.updatedAt)}</time>
              </Link>
            ))}
            {!loading && summary?.recentExamForms.length === 0 && <p className={styles.emptyHint}>Chưa có bộ đề. Tạo bộ đề đầu tiên để bắt đầu.</p>}
          </div>
        </article>
      </section>

      <section className={`panel ${styles.shortcuts}`}>
        <div className="panel-heading">
          <div><h2>Lối tắt</h2><p>Đi nhanh đến các khu vực quản lý thường dùng</p></div>
        </div>
        <div className={styles.shortcutGrid}>
          <Link className={styles.shortcut} href="/questions"><span className="stat-icon violet"><FileQuestion size={17} /></span><span><b>Kho câu hỏi</b><small>Tìm và chuẩn hóa nội dung</small></span><ArrowRight size={15} /></Link>
          <Link className={styles.shortcut} href="/exam-forms"><span className="stat-icon blue"><ClipboardList size={17} /></span><span><b>Bộ đề thi</b><small>Cấu hình form và section</small></span><ArrowRight size={15} /></Link>
          <Link className={styles.shortcut} href="/topics"><span className="stat-icon mint"><Boxes size={17} /></span><span><b>Chủ đề & Unit</b><small>Quản lý phân loại học tập</small></span><ArrowRight size={15} /></Link>
        </div>
      </section>

      <footer className="page-footer"><span>© 2026 OralBank <i /> PEN401 Academic Workspace</span><span><span className={`footer-status ${!error && !loading ? "online" : ""}`} />{error ? "Cần kiểm tra kết nối backend" : loading ? "Đang tải dữ liệu" : "Dữ liệu đồng bộ với backend"}</span></footer>
    </div>
  );
}
