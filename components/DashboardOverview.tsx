"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileQuestion,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { getDashboardSummary, skillLabels, type DashboardSummary, type QuestionSkill } from "@/lib/dashboard";
import styles from "@/app/overview.module.css";
import { useSubjectWorkspace } from "@/lib/subject-workspace";

const formatNumber = new Intl.NumberFormat("vi-VN");
const skillOrder: QuestionSkill[] = ["READING", "LISTENING", "INTEGRATED", "VOCABULARY", "GRAMMAR", "WRITING", "SPEAKING"];

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(date);
}

function formatTime(value: Date) {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(value);
}

function messageFor(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return "Tài khoản hiện tại không có quyền xem số liệu tổng quan.";
    if (error.status >= 500) return "Backend đang gặp sự cố. Hãy thử tải lại sau ít phút.";
    return "Không tải được số liệu tổng quan. Hãy thử tải lại.";
  }
  return "Không kết nối được backend. Kiểm tra kết nối mạng rồi thử lại.";
}

function LoadingRows() {
  return (
    <div className={styles.skeletonRows} aria-label="Đang tải số liệu" aria-busy="true">
      {skillOrder.slice(0, 5).map((skill) => <div className={styles.skeletonRow} key={skill}><i /><span /></div>)}
    </div>
  );
}

export default function DashboardOverview() {
  const workspace = useSubjectWorkspace();
  const workspaceSubjectId = workspace.current?.id;
  const workspaceSubjectKey = workspaceSubjectId === undefined ? null : String(workspaceSubjectId);
  const [summaryState, setSummaryState] = useState<{ subjectId: string; data: DashboardSummary } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorState, setErrorState] = useState<{ subjectId: string; message: string } | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (workspace.loading || workspaceSubjectId === undefined) return;
    let active = true;
    const subjectId = String(workspaceSubjectId);
    const timer = window.setTimeout(() => {
      setLoading(true);
      void getDashboardSummary(workspaceSubjectId)
        .then((data) => {
          if (!active) return;
          setSummaryState({ subjectId, data });
          setLastLoadedAt(new Date());
          setErrorState(null);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          setSummaryState((current) =>
            current?.subjectId === subjectId ? current : null,
          );
          setErrorState({ subjectId, message: messageFor(cause) });
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [reloadKey, workspace.loading, workspaceSubjectId]);

  const currentSummary = summaryState?.subjectId === workspaceSubjectKey ? summaryState.data : null;
  const counts = currentSummary?.counts;
  const recentExamForms = currentSummary?.recentExamForms ?? [];
  const maxSkillCount = Math.max(1, ...(currentSummary?.questionBySkill.map((item) => item.count) ?? [0]));
  const hasData = currentSummary !== null;
  const error = errorState?.subjectId === workspaceSubjectKey ? errorState.message : "";
  const workspaceReady = !workspace.loading && workspace.current !== null;
  const isLoading = !workspaceReady || loading || (!hasData && !error);

  function reload() {
    setErrorState(null);
    setRefreshing(true);
    setReloadKey((key) => key + 1);
  }

  const metrics = [
    {
      label: "Câu hỏi trong kho",
      value: counts?.questions,
      detail: "Nội dung đã lưu trên hệ thống",
      icon: <FileQuestion size={18} aria-hidden="true" />,
      tone: "violet",
    },
    {
      label: "Bộ đề",
      value: counts?.examForms,
      detail: "Mẫu đề đang được quản lý",
      icon: <ClipboardList size={18} aria-hidden="true" />,
      tone: "blue",
    },
    {
      label: "Chủ đề hoạt động",
      value: counts?.activeTopics,
      detail: hasData ? `${formatNumber.format(counts?.topics ?? 0)} chủ đề đã tạo` : "Số liệu từ backend",
      icon: <Boxes size={18} aria-hidden="true" />,
      tone: "mint",
    },
    {
      label: "Đơn vị học tập",
      value: counts?.units,
      detail: hasData ? `${formatNumber.format(counts?.unassignedUnits ?? 0)} chưa gắn chủ đề` : "Số liệu từ backend",
      icon: <BookOpen size={18} aria-hidden="true" />,
      tone: "amber",
    },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div className={styles.headingCopy}>
          <div className="eyebrow"><span className="eyebrow-dot" />QUẢN LÝ KHO ĐỀ</div>
          <h1>Tổng quan quản lý · {workspace.current?.name ?? "Không gian môn học"}</h1>
          <p>Theo dõi dữ liệu và đi nhanh đến các khu vực vận hành thường dùng.</p>
        </div>
        <div className={styles.headingActions}>
          <div className={styles.syncStatus} role="status" aria-live="polite">
            <span className={`${styles.statusDot} ${error && !hasData ? styles.statusError : ""}`} />
            <span>{isLoading ? "Đang tải dữ liệu" : error && !hasData ? "Chưa kết nối" : "Dữ liệu trực tiếp"}</span>
            {hasData && lastLoadedAt && <time dateTime={lastLoadedAt.toISOString()}>· {formatTime(lastLoadedAt)}</time>}
          </div>
          <button className="secondary-button" type="button" onClick={reload} disabled={isLoading || refreshing}>
            <RefreshCw size={15} className={refreshing ? styles.spinning : ""} />
            {refreshing ? "Đang tải..." : "Làm mới"}
          </button>
        </div>
      </header>

          {error && (
        <div className={`${styles.notice} ${hasData ? styles.noticeWarning : styles.noticeError}`} role="alert">
          <TriangleAlert size={17} />
          <span>{hasData ? `${error} Đang hiển thị lần tải thành công gần nhất.` : error}</span>
          <button type="button" onClick={reload} disabled={refreshing}>Thử lại</button>
        </div>
      )}

      <section className={styles.metrics} aria-label="Chỉ số quản lý">
        {metrics.map((metric, index) => (
          <article className={styles.metric} key={metric.label}>
            <span className={`${styles.metricIcon} ${styles[metric.tone]}`}>{metric.icon}</span>
            <div className={styles.metricBody}>
              <h2>{metric.label}</h2>
              <div className={styles.metricValue}>
                {isLoading && !hasData ? <span className={styles.valueSkeleton} /> : hasData ? formatNumber.format(metric.value ?? 0) : "—"}
              </div>
              <p>{hasData || isLoading ? metric.detail : "Chưa có dữ liệu để hiển thị"}</p>
            </div>
            {index < metrics.length - 1 && <span className={styles.metricDivider} aria-hidden="true" />}
          </article>
        ))}
      </section>

      <section className={styles.contentGrid}>
        <article className={`panel ${styles.panel}`}>
          <div className="panel-heading">
            <div><h2>Phân bố câu hỏi theo kỹ năng</h2><p>Số lượng câu hỏi hiện có trong từng nhóm</p></div>
            <span className={styles.totalBadge}>{hasData ? `${formatNumber.format(counts?.questions ?? 0)} câu` : "—"}</span>
          </div>
          {isLoading && !hasData ? <LoadingRows /> : !hasData ? (
            <div className={styles.panelEmpty}>
              <span className={styles.emptyIcon}><TriangleAlert size={19} /></span>
              <b>Chưa có số liệu</b>
              <span>Kết nối backend để xem phân bố câu hỏi.</span>
            </div>
          ) : (counts?.questions ?? 0) === 0 ? (
            <div className={styles.panelEmpty}>
              <span className={styles.emptyIcon}><FileQuestion size={19} /></span>
              <b>Kho câu hỏi chưa có dữ liệu</b>
              <span>Thêm câu hỏi đầu tiên để bắt đầu theo dõi cơ cấu nội dung.</span>
              <Link href="/questions">Mở kho câu hỏi <ArrowRight size={14} /></Link>
            </div>
          ) : (
            <div className={styles.skillList} role="list" aria-label="Số câu hỏi theo kỹ năng">
              {skillOrder.map((skill) => {
                const amount = currentSummary.questionBySkill.find((item) => item.skillTag === skill)?.count ?? 0;
                const percent = Math.round(amount / maxSkillCount * 100);
                return (
                  <div className={styles.skillRow} key={skill} role="listitem" aria-label={`${skillLabels[skill]}: ${formatNumber.format(amount)} câu`}>
                    <div className={styles.skillMeta}>
                      <span><i className={`${styles.skillDot} ${styles[`dot_${skill.toLowerCase()}`]}`} />{skillLabels[skill]}</span>
                      <b>{formatNumber.format(amount)}</b>
                    </div>
                    <div className={styles.track} aria-hidden="true"><span className={styles[`bar_${skill.toLowerCase()}`]} style={{ width: `${Math.max(amount > 0 ? 3 : 0, percent)}%` }} /></div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className={`panel ${styles.panel}`}>
          <div className="panel-heading">
            <div><h2>Việc cần kiểm tra</h2><p>Các mục ảnh hưởng đến phân loại dữ liệu</p></div>
            <span className={styles.taskCount}>{hasData ? formatNumber.format(counts?.unassignedUnits ?? 0) : "—"}</span>
          </div>
          {!hasData ? (
            <div className={styles.panelEmpty}><span>Thông tin sẽ hiển thị khi tải được dữ liệu.</span></div>
          ) : (
            <div className={styles.taskList}>
              {(counts?.unassignedUnits ?? 0) > 0 ? (
                <Link className={styles.taskItem} href="/topics">
                  <span className={`${styles.taskIcon} ${styles.taskIconWarning}`}><TriangleAlert size={17} /></span>
                  <span className={styles.taskCopy}><b>Unit chưa gắn chủ đề</b><small>{formatNumber.format(counts?.unassignedUnits ?? 0)} đơn vị cần được phân loại</small></span>
                  <ArrowRight size={16} />
                </Link>
              ) : (
                <div className={styles.taskItem}>
                  <span className={`${styles.taskIcon} ${styles.taskIconSuccess}`}><CheckCircle2 size={17} /></span>
                  <span className={styles.taskCopy}><b>Phân loại Unit</b><small>Tất cả Unit đã được gắn chủ đề</small></span>
                </div>
              )}
              {(counts?.topics ?? 0) === 0 ? (
                <Link className={styles.taskItem} href="/topics">
                  <span className={`${styles.taskIcon} ${styles.taskIconNeutral}`}><Boxes size={17} /></span>
                  <span className={styles.taskCopy}><b>Chưa có chủ đề</b><small>Tạo chủ đề để tổ chức nội dung</small></span>
                  <ArrowRight size={16} />
                </Link>
              ) : (
                <div className={styles.taskItem}>
                  <span className={`${styles.taskIcon} ${styles.taskIconSuccess}`}><CheckCircle2 size={17} /></span>
                  <span className={styles.taskCopy}><b>Chủ đề đang hoạt động</b><small>{formatNumber.format(counts?.activeTopics ?? 0)} / {formatNumber.format(counts?.topics ?? 0)} chủ đề</small></span>
                </div>
              )}
              <Link className={styles.manageLink} href="/topics">Mở quản lý Chủ đề & Unit <ArrowRight size={14} /></Link>
            </div>
          )}
        </article>
      </section>

      <section className={`panel ${styles.recentPanel}`}>
        <div className="panel-heading">
          <div><h2>Bộ đề cập nhật gần đây</h2><p>Mở danh sách để xem cấu trúc hoặc tiếp tục cấu hình</p></div>
          <Link className={styles.textLink} href="/exam-forms">Quản lý bộ đề <ArrowRight size={14} /></Link>
        </div>
        <div className={styles.recentContent}>
          <div className={styles.recentColumn}>
            {!hasData ? (
              <div className={styles.recentEmpty}>
                {isLoading ? <span className={styles.inlineSkeleton} aria-label="Đang tải danh sách bộ đề" /> : <><b>Không tải được danh sách bộ đề</b><span>Thử tải lại sau khi kiểm tra kết nối backend.</span></>}
              </div>
            ) : recentExamForms.length === 0 ? (
              <div className={styles.recentEmpty}>
                <b>Chưa có bộ đề nào</b><span>Tạo mẫu đề đầu tiên để bắt đầu quản lý cấu trúc thi.</span>
                <Link className={styles.inlineAction} href="/exam-forms">Mở quản lý bộ đề <ArrowRight size={14} /></Link>
              </div>
            ) : (
              <div className={styles.recentList} role="list" aria-label="Bộ đề mới cập nhật">
                {recentExamForms.map((form) => (
                  <Link className={styles.recentItem} href="/exam-forms" key={form.id} role="listitem">
                    <span className={styles.formIcon}><ClipboardList size={18} /></span>
                    <span className={styles.formCopy}><b>{form.title}</b><small>{form.formNo}</small></span>
                    <span className={styles.updatedAt}><Clock3 size={14} /><time dateTime={form.updatedAt}>{formatDate(form.updatedAt)}</time></span>
                    <ArrowRight className={styles.recentArrow} size={16} />
                  </Link>
                ))}
              </div>
            )}
          </div>
          <aside className={styles.quickActions} aria-label="Truy cập nhanh">
            <h3>Truy cập nhanh</h3>
            <Link href="/questions"><span className={`${styles.quickIcon} ${styles.violet}`}><FileQuestion size={16} /></span><span>Kho câu hỏi</span><ArrowRight size={15} /></Link>
            <Link href="/exam-forms"><span className={`${styles.quickIcon} ${styles.blue}`}><ClipboardList size={16} /></span><span>Bộ đề thi</span><ArrowRight size={15} /></Link>
            <Link href="/topics"><span className={`${styles.quickIcon} ${styles.mint}`}><Boxes size={16} /></span><span>Chủ đề & Unit</span><ArrowRight size={15} /></Link>
          </aside>
        </div>
      </section>

      <footer className={styles.footer}>
          <span>OralBank <i /> Không gian học thuật</span>
        <span><span className={`${styles.statusDot} ${error && !hasData ? styles.statusError : ""}`} />{error && !hasData ? "Backend chưa đồng bộ" : isLoading ? "Đang tải dữ liệu" : "Đồng bộ trực tiếp với backend"}</span>
      </footer>
    </div>
  );
}
