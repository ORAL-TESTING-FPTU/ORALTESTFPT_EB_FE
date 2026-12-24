"use client";

import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, PanelRightClose, PanelRightOpen } from "lucide-react";
import styles from "./ValidationInspector.module.css";

export type ValidationSeverity = "error" | "warning";
export type ValidationTarget = {
  id: string;
  label: string;
  detail: string;
};
export type ValidationGroup = {
  id: string;
  severity: ValidationSeverity;
  rule: string;
  title: string;
  description: string;
  location: string;
  cause: string;
  fix: string;
  targets: ValidationTarget[];
};
export type ValidationStatus = "unchecked" | "valid" | "invalid" | "stale";

export default function ValidationInspector({
  status,
  groups,
  loading = false,
  collapsed,
  onCollapsedChange,
  onSelectTarget,
}: {
  status: ValidationStatus;
  groups: ValidationGroup[];
  loading?: boolean;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onSelectTarget: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | ValidationSeverity>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const errors = groups.filter((group) => group.severity === "error").length;
  const warnings = groups.filter((group) => group.severity === "warning").length;
  const filteredGroups = useMemo(() => filter === "all" ? groups : groups.filter((group) => group.severity === filter), [filter, groups]);

  function toggleGroup(id: string) {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (collapsed) {
    return <aside className={styles.collapsed} aria-label="Kiểm tra đề thi">
      <button type="button" className={styles.reopen} onClick={() => onCollapsedChange(false)} aria-label="Mở bảng kiểm tra đề thi" title="Mở bảng kiểm tra đề thi">
        <PanelRightOpen size={16} />
        <span>Kiểm tra</span>
        {errors + warnings > 0 && <b>{errors + warnings}</b>}
      </button>
    </aside>;
  }

  return <aside className={styles.panel} aria-label="Kiểm tra đề thi" aria-live="polite">
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <div className={styles.title}><CheckCircle2 size={16} /><h2>Kiểm tra đề thi</h2></div>
        <button type="button" className={styles.collapse} onClick={() => onCollapsedChange(true)} aria-label="Thu gọn bảng kiểm tra" title="Thu gọn bảng kiểm tra"><PanelRightClose size={15} /></button>
      </div>
      <div className={styles.statusRow}>
        <span className={`${styles.status} ${styles[`status_${status}`]}`}>
          {loading ? "Đang tải" : status === "invalid" ? "Cần xử lý" : status === "valid" ? "Hợp lệ" : status === "stale" ? "Cần kiểm tra lại" : "Chưa kiểm tra"}
        </span>
        <span>{errors} lỗi</span><span>{warnings} cảnh báo</span>
      </div>
    </header>

    <div className={styles.body}>
      {loading ? <div className={styles.state}><span className={styles.spinner} /><b>Đang tải dữ liệu bộ đề</b><p>Kết quả kiểm tra sẽ hiển thị khi dữ liệu sẵn sàng.</p></div>
        : status === "invalid" && groups.length === 0 ? <div className={styles.state}><AlertCircle size={19} /><b>Không đọc được chi tiết lỗi</b><p>Thử gửi lại bộ đề để kiểm tra và nhận kết quả mới.</p></div>
        : status === "valid" ? <div className={`${styles.state} ${styles.valid}`}><CheckCircle2 size={20} /><b>Đề thi hợp lệ</b><p>Lần kiểm tra gần nhất không phát hiện lỗi hoặc cảnh báo.</p></div>
        : status === "stale" ? <div className={styles.state}><CircleHelp size={19} /><b>Dữ liệu đã thay đổi</b><p>Gửi lại bộ đề để chạy kiểm tra mới trên nội dung hiện tại.</p></div>
        : status === "unchecked" ? <div className={styles.state}><CircleHelp size={19} /><b>Chưa có kết quả kiểm tra</b><p>Kết quả validation sẽ xuất hiện sau khi bạn gửi bộ đề đi duyệt.</p></div>
        : <>
          <div className={styles.summary}>
            <AlertTriangle size={15} />
            <span>{errors} nhóm lỗi cần xử lý trước khi gửi duyệt{warnings ? ` · ${warnings} nhóm cần lưu ý` : ""}.</span>
          </div>
          <div className={styles.filters} role="group" aria-label="Lọc mức độ validation">
            <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Tất cả <span>{groups.length}</span></button>
            <button type="button" aria-pressed={filter === "error"} onClick={() => setFilter("error")}>Lỗi <span>{errors}</span></button>
            <button type="button" aria-pressed={filter === "warning"} onClick={() => setFilter("warning")}>Cảnh báo <span>{warnings}</span></button>
          </div>
          {filteredGroups.length === 0 ? <p className={styles.noFilterResults}>Không có mục phù hợp với bộ lọc này.</p> : <div className={styles.groups}>
            {filteredGroups.map((group) => {
              const isExpanded = !collapsedGroups.has(group.id);
              return <section className={`${styles.group} ${group.severity === "error" ? styles.groupError : styles.groupWarning}`} key={group.id}>
                <button type="button" className={styles.groupButton} aria-expanded={isExpanded} onClick={() => toggleGroup(group.id)}>
                  {group.severity === "error" ? <AlertCircle size={15} /> : <AlertTriangle size={15} />}
                  <span><b>{group.title}</b><small>{group.targets.length ? `${group.targets.length} vị trí bị ảnh hưởng` : group.location}</small></span>
                  <i>{isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</i>
                </button>
                {isExpanded && <div className={styles.groupBody}>
                  <p className={styles.issueMessage}><b>{group.severity === "error" ? "Lỗi" : "Cảnh báo"}</b><span>{group.description}</span></p>
                  <dl><div><dt>Vị trí</dt><dd>{group.location}</dd></div><div><dt>Nguyên nhân</dt><dd>{group.cause}</dd></div><div><dt>Cách khắc phục</dt><dd>{group.fix}</dd></div></dl>
                  {group.targets.length > 0 && <div className={styles.targets}>
                    <b>Câu hỏi bị ảnh hưởng</b>
                    {group.targets.map((target) => <button type="button" key={target.id} onClick={() => onSelectTarget(target.id)}><span>{target.label}</span><small>{target.detail}</small><ChevronRight size={13} /></button>)}
                  </div>}
                  <small className={styles.rule}>{group.rule}</small>
                </div>}
              </section>;
            })}
          </div>}
        </>}
    </div>
  </aside>;
}
