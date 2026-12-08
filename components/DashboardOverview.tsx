"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpenCheck, CheckCircle2, ClipboardList, FolderTree, Layers3, LayoutDashboard, Pencil, ShieldCheck, TriangleAlert } from "lucide-react";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import SubjectFormModal from "@/components/SubjectFormModal";
import type { WorkspaceAccount } from "@/components/WorkspaceSidebar";
import { ApiError, apiFetch } from "@/lib/api";
import { getDashboardSummary, skillLabels, type DashboardSummary } from "@/lib/dashboard";
import { subjectCoverClass } from "@/lib/subject-cover";
import { clearSubjectWorkspaceCookie, invalidateSubjectCache, useSubjectWorkspace } from "@/lib/subject-workspace";
import type { SubjectDetail, SubjectUnit } from "@/lib/subjects";
import type { ExamTemplate } from "@/lib/templates";
import styles from "@/app/overview.module.css";

const formatNumber = new Intl.NumberFormat("vi-VN");
const HEAT_STEPS = 5;
const TAB_INDICATOR_BASE_WIDTH = 100;

type OverviewData = {
  subjectId: number;
  detail: SubjectDetail;
  summary: DashboardSummary;
  templates: ExamTemplate[];
};

type TopicRow = { key: string; code: string; name: string; inactive: boolean; units: SubjectUnit[]; questions: number };
const DASHBOARD_TABS = [
  { id: "overview", label: "Tổng quan", Icon: LayoutDashboard },
  { id: "questions", label: "Câu hỏi", Icon: BookOpenCheck },
  { id: "exams", label: "Bộ đề & template", Icon: ClipboardList },
  { id: "readiness", label: "Sẵn sàng", Icon: ShieldCheck },
] as const;
type DashboardTab = (typeof DASHBOARD_TABS)[number]["id"];

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(date);
}

function messageFor(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return "Tài khoản hiện tại không có quyền xem môn học này.";
    if (error.status >= 500) return "Backend đang gặp sự cố. Hãy thử tải lại sau ít phút.";
    return error.message || "Không tải được thông tin môn học.";
  }
  return "Không kết nối được backend. Kiểm tra kết nối mạng rồi thử lại.";
}

async function loadOverview(subjectId: number): Promise<OverviewData> {
  const [detail, summary, templates] = await Promise.all([
    apiFetch<SubjectDetail>(`/api/v1/subjects/${subjectId}`),
    getDashboardSummary(subjectId),
    apiFetch<ExamTemplate[]>("/api/v1/templates"),
  ]);
  return { subjectId, detail, summary, templates: templates.filter((template) => template.subjectId === subjectId) };
}

const questionsOf = (unit: SubjectUnit) => unit._count?.items ?? 0;

/** Sequential step 0..HEAT_STEPS for a unit's question count (0 = empty). */
function heatStep(value: number, max: number) {
  if (value <= 0) return 0;
  return Math.min(HEAT_STEPS, Math.max(1, Math.ceil((value / max) * HEAT_STEPS)));
}

/** Horizontal single-series bar row: label · bar · value at the tip. */
function BarRow({ label, sub, value, max, unit }: { label: string; sub?: string; value: number; max: number; unit: string }) {
  const width = value > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className={styles.barRow} role="listitem" tabIndex={0} aria-label={`${label}: ${formatNumber.format(value)} ${unit}`} data-tip={`${label} · ${formatNumber.format(value)} ${unit}`}>
      <span className={styles.barLabel}>
        <b>{label}</b>
        {sub && <small>{sub}</small>}
      </span>
      <span className={styles.barTrack} aria-hidden="true">
        <span className={styles.barRail}>
          <span className={styles.barFill} style={{ width: `${width}%` }} />
        </span>
        <span className={styles.barValue}>{formatNumber.format(value)}</span>
      </span>
    </div>
  );
}

export default function DashboardOverview({ account }: { account: WorkspaceAccount }) {
  const router = useRouter();
  const workspace = useSubjectWorkspace();
  const subjectId = workspace.current?.id;

  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const [tabIndicator, setTabIndicator] = useState({ x: 0, scale: 0 });
  const activeTabIndex = DASHBOARD_TABS.findIndex((tab) => tab.id === activeTab);

  const measureTabIndicator = useCallback(() => {
    const list = tabListRef.current;
    const button = tabRefs.current[activeTabIndex];
    if (!list || !button) return;

    const listRect = list.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    setTabIndicator({
      x: buttonRect.left - listRect.left + list.scrollLeft,
      scale: buttonRect.width / TAB_INDICATOR_BASE_WIDTH,
    });
  }, [activeTabIndex]);

  useLayoutEffect(() => {
    measureTabIndicator();
    const list = tabListRef.current;
    if (!list) return;

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measureTabIndicator);
      return () => window.removeEventListener("resize", measureTabIndicator);
    }

    const observer = new ResizeObserver(measureTabIndicator);
    observer.observe(list);
    tabRefs.current.forEach((button) => { if (button) observer.observe(button); });
    return () => observer.disconnect();
  }, [measureTabIndicator]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % DASHBOARD_TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + DASHBOARD_TABS.length) % DASHBOARD_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = DASHBOARD_TABS.length - 1;
    else return;

    event.preventDefault();
    setActiveTab(DASHBOARD_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  const refresh = useCallback(async (id: number) => {
    setError("");
    try {
      setData(await loadOverview(id));
    } catch (cause) {
      setError(messageFor(cause));
    }
  }, []);

  useEffect(() => {
    if (workspace.loading || subjectId === undefined) return;
    const timer = window.setTimeout(() => void refresh(subjectId), 0);
    return () => window.clearTimeout(timer);
  }, [workspace.loading, subjectId, refresh]);

  async function deleteSubject() {
    if (!data) return;
    setDeleting(true);
    try {
      await apiFetch<void>(`/api/v1/subjects/${data.subjectId}`, { method: "DELETE" });
      clearSubjectWorkspaceCookie();
      invalidateSubjectCache();
      router.replace("/workspace");
    } catch (cause) {
      setError(messageFor(cause));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  // Ignore data that belongs to a subject the user has just switched away from.
  const current = data && data.subjectId === subjectId ? data : null;

  if (!current) {
    return (
      <div className={styles.page}>
        {error ? (
          <div className={styles.notice} role="alert">
            <TriangleAlert size={17} />
            <span>{error}</span>
            {subjectId !== undefined && <button type="button" onClick={() => void refresh(subjectId)}>Thử lại</button>}
          </div>
        ) : (
          <div aria-busy="true" aria-label="Đang tải thông tin môn học">
            <div className={styles.heroSkeleton} />
            <div className={styles.kpis}>{Array.from({ length: 5 }, (_, index) => <div key={index} className={styles.kpiSkeleton} />)}</div>
            <div className={styles.blockSkeleton} />
          </div>
        )}
      </div>
    );
  }

  const { detail, summary, templates } = current;
  const counts = summary.counts;

  const topicRows: TopicRow[] = detail.topics.map((topic) => ({
    key: `t${topic.id}`,
    code: topic.code,
    name: topic.name,
    inactive: !topic.isActive,
    units: [...topic.units].sort((a, b) => a.unitNo - b.unitNo),
    questions: topic.units.reduce((sum, unit) => sum + questionsOf(unit), 0),
  }));
  if (detail.unassignedUnits.length) {
    topicRows.push({
      key: "unassigned",
      code: "",
      name: "Chưa gán chủ đề",
      inactive: false,
      units: [...detail.unassignedUnits].sort((a, b) => a.unitNo - b.unitNo),
      questions: detail.unassignedUnits.reduce((sum, unit) => sum + questionsOf(unit), 0),
    });
  }
  const allUnits = topicRows.flatMap((row) => row.units);
  const maxUnitQuestions = Math.max(1, ...allUnits.map(questionsOf));
  const maxTopicQuestions = Math.max(1, ...topicRows.map((row) => row.questions));
  const emptyUnits = allUnits.filter((unit) => questionsOf(unit) === 0).length;

  const skills = [...summary.questionBySkill].filter((item) => item.count > 0).sort((a, b) => b.count - a.count);
  const maxSkill = Math.max(1, ...skills.map((item) => item.count));
  const templatesWithoutForms = templates.filter((template) => template._count.examForms === 0).length;
  const maxTemplateForms =Math.max(1, ...templates.map((template) => template._count.examForms));

  const checks = [
    { ok: counts.topics > 0, label: counts.topics > 0 ? `${counts.activeTopics}/${counts.topics} chủ đề đang hoạt động` : "Chưa có chủ đề", href: "/topics" },
    { ok: counts.unassignedUnits === 0, label: counts.unassignedUnits === 0 ? "Mọi Unit đã gán chủ đề" : `${counts.unassignedUnits} Unit chưa gán chủ đề`, href: "/topics" },
    { ok: emptyUnits === 0, label: emptyUnits === 0 ? "Unit nào cũng có câu hỏi" : `${emptyUnits} Unit chưa có câu hỏi`, href: "/questions" },
    { ok: templates.length > 0, label: templates.length > 0 ? `${templates.length} template đề thi` : "Chưa có template đề thi", href: "/templates" },
    {
      ok: counts.examForms > 0 && templatesWithoutForms === 0,
      label: counts.examForms === 0
        ? "Chưa có bộ đề nào"
        : templatesWithoutForms === 0 ? "Template nào cũng có bộ đề" : `${templatesWithoutForms} template chưa có bộ đề`,
      href: "/exam-forms",
    },
  ];
  const readyCount = checks.filter((check) => check.ok).length;

  const kpis = [
    { label: "Câu hỏi", value: counts.questions, Icon: BookOpenCheck },
    { label: "Bộ đề", value: counts.examForms, Icon: ClipboardList },
    { label: "Template", value: templates.length, Icon: LayoutDashboard },
    { label: "Chủ đề", value: counts.topics, Icon: FolderTree },
    { label: "Unit", value: counts.units, Icon: Layers3 },
  ];
  const tabBadges: Partial<Record<DashboardTab, string>> = {
    questions: formatNumber.format(counts.questions),
    exams: formatNumber.format(counts.examForms + templates.length),
    readiness: `${readyCount}/${checks.length}`,
  };

  const readinessSummary = (
    <section className={styles.card} aria-labelledby="health-summary-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="health-summary-title">Mức độ sẵn sàng</h2>
          <p>{readyCount}/{checks.length} tiêu chí đạt</p>
        </div>
        <button className={styles.textAction} type="button" onClick={() => setActiveTab("readiness")}>
          Xem checklist <ArrowRight size={14} />
        </button>
      </div>
      <div className={styles.meter} aria-label={`${readyCount} trên ${checks.length} tiêu chí đạt`} role="img">
        {checks.map((check, index) => <i key={index} className={check.ok ? styles.meterOk : styles.meterWarn} />)}
      </div>
      {checks.every((check) => check.ok) ? (
        <p className={styles.allReady}><CheckCircle2 size={16} /> Môn học đã đạt mọi tiêu chí.</p>
      ) : (
        <ul className={styles.warningList}>
          {checks.filter((check) => !check.ok).slice(0, 3).map((check) => (
            <li key={check.label}><TriangleAlert size={15} />{check.label}</li>
          ))}
        </ul>
      )}
    </section>
  );

  const recentFormsCard = (
    <section className={styles.card} aria-labelledby="recent-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="recent-title">Bộ đề cập nhật gần đây</h2>
          <p>{summary.recentExamForms.length ? "Theo thời gian chỉnh sửa" : "Chưa có hoạt động"}</p>
        </div>
        <Link className={styles.textAction} href="/exam-forms">Tất cả bộ đề <ArrowRight size={14} /></Link>
      </div>
      {summary.recentExamForms.length === 0 ? (
        <div className={styles.emptyWithAction}>
          <span>Chưa có bộ đề trong môn học này.</span>
          <Link href="/exam-forms">Tạo bộ đề <ArrowRight size={14} /></Link>
        </div>
      ) : (
        <ol className={styles.timeline}>
          {summary.recentExamForms.map((form) => (
            <li key={form.id}>
              <span className={styles.timelineDot} aria-hidden="true" />
              <Link className={styles.timelineCopy} href={`/exam-forms/${form.id}/configure`}>
                <b>{form.title}</b>
                <small>{form.formNo}</small>
              </Link>
              <time dateTime={form.updatedAt}>{formatDate(form.updatedAt)}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  const heatmapCard = (
    <section className={styles.card} aria-labelledby="heatmap-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="heatmap-title">Câu hỏi theo chủ đề & Unit</h2>
          <p>Mỗi ô là một Unit; màu đậm hơn nghĩa là có nhiều câu hỏi hơn</p>
        </div>
        <div className={styles.heatLegend} aria-hidden="true">
          <span>0</span>
          {Array.from({ length: HEAT_STEPS + 1 }, (_, step) => <i key={step} className={styles[`heat${step}`]} />)}
          <span>{formatNumber.format(maxUnitQuestions)} câu</span>
        </div>
      </div>
      {topicRows.length === 0 ? (
        <div className={styles.emptyWithAction}>
          <span>Môn học chưa có chủ đề hoặc Unit.</span>
          <Link href="/topics">Mở Chủ đề & Unit <ArrowRight size={14} /></Link>
        </div>
      ) : (
        <div className={styles.heatmap} role="table" aria-label="Số câu hỏi theo Unit">
          {topicRows.map((row) => (
            <div className={styles.heatRow} role="row" key={row.key}>
              <div className={styles.heatTopic} role="rowheader">
                {row.code && <span className={styles.heatCode}>{row.code}</span>}
                <span className={styles.heatName}>
                  {row.name}
                  {row.inactive && <em> · đã tắt</em>}
                </span>
              </div>
              <div className={styles.heatCells} role="cell">
                {row.units.length === 0 ? (
                  <span className={styles.heatNone}>Chưa có Unit</span>
                ) : (
                  row.units.map((unit) => {
                    const value = questionsOf(unit);
                    const step = heatStep(value, maxUnitQuestions);
                    const tip = `U${unit.unitNo} · ${unit.unitName} — ${value} câu hỏi, ${unit._count?.parts ?? 0} đề`;
                    return (
                      <span key={unit.id} tabIndex={0} className={`${styles.heatCell} ${styles[`heat${step}`]}`} data-tip={tip} aria-label={tip}>
                        U{unit.unitNo}
                      </span>
                    );
                  })
                )}
              </div>
              <div className={styles.heatTotal} role="cell">
                <span className={styles.heatTotalBar} style={{ "--w": `${(row.questions / maxTopicQuestions) * 100}%` } as CSSProperties} aria-hidden="true" />
                <b>{formatNumber.format(row.questions)}</b>
              </div>
            </div>
          ))}
        </div>
      )}
      <Link className={styles.cardFooterAction} href="/topics">Quản lý chủ đề và Unit <ArrowRight size={14} /></Link>
    </section>
  );

  const skillsCard = (
    <section className={styles.card} aria-labelledby="skills-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="skills-title">Phân bổ theo kỹ năng</h2>
          <p>{formatNumber.format(counts.questions)} câu hỏi trong kho</p>
        </div>
        <Link className={styles.textAction} href="/questions">Kho câu hỏi <ArrowRight size={14} /></Link>
      </div>
      {skills.length === 0 ? (
        <div className={styles.emptyWithAction}>
          <span>Chưa có câu hỏi trong môn học này.</span>
          <Link href="/questions">Thêm câu hỏi <ArrowRight size={14} /></Link>
        </div>
      ) : (
        <div className={styles.bars} role="list">
          {skills.map((item) => <BarRow key={item.skillTag} label={skillLabels[item.skillTag]} value={item.count} max={maxSkill} unit="câu" />)}
        </div>
      )}
    </section>
  );

  const templatesCard = (
    <section className={styles.card} aria-labelledby="templates-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="templates-title">Bộ đề theo template</h2>
          <p>{formatNumber.format(counts.examForms)} bộ đề · {formatNumber.format(templates.length)} template</p>
        </div>
        <Link className={styles.textAction} href="/templates">Quản lý template <ArrowRight size={14} /></Link>
      </div>
      {templates.length === 0 ? (
        <div className={styles.emptyWithAction}>
          <span>Môn học chưa có template đề thi.</span>
          <Link href="/templates">Tạo template <ArrowRight size={14} /></Link>
        </div>
      ) : (
        <div className={styles.bars} role="list">
          {templates.map((template) => (
            <BarRow key={template.id} label={template.code} sub={`${template._count.parts} part · ${template._count.sections} section${template.isActive ? "" : " · đã tắt"}`} value={template._count.examForms} max={maxTemplateForms} unit="bộ đề" />
          ))}
        </div>
      )}
    </section>
  );

  const readinessDetails = (
    <section className={styles.card} aria-labelledby="health-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="health-title">Checklist sẵn sàng</h2>
          <p>{readyCount}/{checks.length} tiêu chí đạt · các mục chưa đạt có đường dẫn xử lý</p>
        </div>
        <span className={`${styles.readinessBadge} ${readyCount === checks.length ? styles.readinessGood : styles.readinessNeedsWork}`}>
          {readyCount === checks.length ? "Đã sẵn sàng" : `${checks.length - readyCount} mục cần xử lý`}
        </span>
      </div>
      <div className={styles.meter} aria-label={`${readyCount} trên ${checks.length} tiêu chí đạt`} role="img">
        {checks.map((check, index) => <i key={index} className={check.ok ? styles.meterOk : styles.meterWarn} />)}
      </div>
      <ul className={styles.checkDetails}>
        {checks.map((check) => (
          <li key={check.label} className={check.ok ? styles.checkOk : styles.checkWarn}>
            <span className={styles.checkText}>
              {check.ok ? <CheckCircle2 size={17} aria-hidden="true" /> : <TriangleAlert size={17} aria-hidden="true" />}
              {check.label}
            </span>
            {check.ok ? <span className={styles.checkComplete}>Đạt</span> : <Link href={check.href}>Xem và xử lý <ArrowRight size={14} /></Link>}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <span className={`${subjectCoverClass(detail.code)} ${styles.heroCover}`} aria-hidden="true">
          <span>{detail.code}</span>
        </span>
        <div className={styles.heroCopy}>
          <div className={styles.heroMeta}>
            <span className="exam-code">{detail.code}</span>
            <span className={`status-pill ${detail.isActive ? "status-active" : "status-inactive"}`}>{detail.isActive ? "Đang hoạt động" : "Đã tắt"}</span>
            <span>Cập nhật {formatDate(detail.updatedAt)}</span>
          </div>
          <h1>{detail.name}</h1>
          {detail.description && <p>{detail.description}</p>}
        </div>
        <button type="button" className="secondary-button" onClick={() => setEditing(true)}>
          <Pencil size={15} />
          Chỉnh sửa
        </button>
      </header>

      {error && (
        <div className={styles.notice} role="alert">
          <TriangleAlert size={17} />
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>Đóng</button>
        </div>
      )}

      <section className={styles.kpis} aria-label="Chỉ số của môn học">
        {kpis.map((kpi) => (
          <div className={styles.kpi} key={kpi.label}>
            <span className={styles.kpiIcon} aria-hidden="true"><kpi.Icon size={18} strokeWidth={1.9} /></span>
            <span className={styles.kpiContent}>
              <span>{kpi.label}</span>
              <b>{formatNumber.format(kpi.value)}</b>
            </span>
          </div>
        ))}
      </section>

      <div ref={tabListRef} className={styles.tabList} role="tablist" aria-label="Nội dung tổng quan môn học">
        {DASHBOARD_TABS.map((tab, index) => {
          const selected = activeTab === tab.id;
          const badge = tabBadges[tab.id];
          return (
            <button
              key={tab.id}
              ref={(element) => { tabRefs.current[index] = element; }}
              id={`subject-dashboard-tab-${tab.id}`}
              className={`${styles.tabButton} ${selected ? styles.tabButtonActive : ""}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="subject-dashboard-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <tab.Icon size={16} aria-hidden="true" />
              <span>{tab.label}</span>
              {badge !== undefined && <span className={styles.tabBadge}>{badge}</span>}
            </button>
          );
        })}
        <span
          className={styles.tabIndicator}
          role="presentation"
          aria-hidden="true"
          style={{ transform: `translateX(${tabIndicator.x}px) scaleX(${tabIndicator.scale})` }}
        />
      </div>

      <div
        className={styles.tabPanel}
        id="subject-dashboard-panel"
        role="tabpanel"
        aria-labelledby={`subject-dashboard-tab-${activeTab}`}
        tabIndex={0}
      >
        {activeTab === "overview" && (
          <div className={styles.grid}>
            {readinessSummary}
            {recentFormsCard}
          </div>
        )}
        {activeTab === "questions" && (
          <div className={styles.questionGrid}>
            {heatmapCard}
            {skillsCard}
          </div>
        )}
        {activeTab === "exams" && (
          <div className={styles.examWorkspace}>
            <section className={styles.examActions} aria-label="Lối tắt quản lý đề thi">
              <div className={styles.examActionsCopy}>
                <span className={styles.examEyebrow}>QUẢN LÝ ĐỀ THI</span>
                <h2>Tiếp tục xây dựng ngân hàng đề</h2>
                <p>Chọn một bước để cập nhật cấu trúc hoặc nội dung thi.</p>
              </div>
              <div className={styles.examActionLinks}>
                <Link href="/exam-forms"><ClipboardList size={16} /> Quản lý bộ đề <ArrowRight size={14} /></Link>
                <Link href="/templates"><LayoutDashboard size={16} /> Quản lý template <ArrowRight size={14} /></Link>
                <Link href="/questions"><BookOpenCheck size={16} /> Kho câu hỏi <ArrowRight size={14} /></Link>
              </div>
            </section>
            <div className={styles.examGrid}>
              {templatesCard}
              {recentFormsCard}
            </div>
          </div>
        )}
        {activeTab === "readiness" && (
          <div className={styles.readinessLayout}>
            {readinessDetails}
            <aside className={styles.nextSteps} aria-label="Lối tắt quản lý">
              <h2>Đi đến quản lý</h2>
              <p>Mở trực tiếp khu vực cần cập nhật trong môn học này.</p>
              <Link href="/topics"><BookOpenCheck size={16} /> Chủ đề & Unit <ArrowRight size={15} /></Link>
              <Link href="/questions"><ClipboardList size={16} /> Kho câu hỏi <ArrowRight size={15} /></Link>
              <Link href="/templates"><LayoutDashboard size={16} /> Template đề thi <ArrowRight size={15} /></Link>
              <Link href="/exam-forms"><ClipboardList size={16} /> Bộ đề thi <ArrowRight size={15} /></Link>
            </aside>
          </div>
        )}
      </div>
      {editing && (
        <SubjectFormModal
          subject={detail}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void refresh(detail.id);
          }}
          onDelete={account.role === "ADMIN" ? () => { setEditing(false); setConfirmDelete(true); } : undefined}
        />
      )}
      {confirmDelete && (
        <ConfirmDeleteDialog
          title="Xóa môn học?"
          subject={`${detail.code} · ${detail.name}`}
          description="Môn học sẽ bị xóa khỏi danh mục và bạn sẽ quay về trang chọn không gian."
          warning="Môn học còn chủ đề, Unit, template hoặc bộ đề thì không thể xóa. Hãy tắt môn học nếu không còn sử dụng."
          confirmLabel="Xóa môn học"
          busy={deleting}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void deleteSubject()}
        />
      )}
    </div>
  );
}
