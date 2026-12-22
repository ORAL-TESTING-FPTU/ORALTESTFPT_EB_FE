import type { ReactNode } from "react";
import { ListChecks, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./ExamTemplateBuilder.module.css";

export function ExamOutlinePanel({
  collapsed,
  onCollapsedChange,
  reopenClassName,
  children,
  footer,
}: {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  reopenClassName?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  if (collapsed) {
    return (
      <button
        className={[styles.reopenPanel, reopenClassName].filter(Boolean).join(" ")}
        type="button"
        aria-label="Mở cấu trúc đề thi"
        title="Mở cấu trúc đề thi"
        onClick={() => onCollapsedChange(false)}
      >
        <PanelLeftOpen size={15} />
        <span>Cấu trúc</span>
      </button>
    );
  }

  return (
    <aside className={styles.outlinePanel} aria-label="Cấu trúc đề thi">
      <header className={styles.panelHeader}>
        <div><ListChecks size={16} /><b>Cấu trúc đề thi</b></div>
        <div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Thu gọn cấu trúc" title="Thu gọn cấu trúc" onClick={() => onCollapsedChange(true)}>
            <PanelLeftClose />
          </Button>
        </div>
      </header>
      <div className={styles.outlineScroll}>{children}</div>
      <footer className={styles.outlineFooter}>{footer}</footer>
    </aside>
  );
}

export function ExamDocumentPanel({ label, children }: { label: string; children: ReactNode }) {
  return <section className={styles.documentPanel} aria-label={label}>{children}</section>;
}
