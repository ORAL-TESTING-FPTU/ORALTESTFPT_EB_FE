"use client";

import { useEffect, type ReactNode } from "react";
import Portal from "./Portal";
import styles from "./exam.module.css";

/** Right-hand side panel with a dimmed backdrop; closes on Esc and on a click outside. */
export default function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <Portal>
    <div className={styles.scrim} onMouseDown={onClose} aria-hidden="true" />
    <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label={label}>{children}</aside>
  </Portal>;
}
