"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "@/lib/icons";
import styles from "./ExamTemplateBuilder.module.css";

type Props = {
  anchorSelector: string;
  title: string;
  error?: string;
  onClose: () => void;
  children: ReactNode;
};

/** Anchored in-place editor shell: the paper stays ProseMirror, controls live in a portal over the clicked anchor. */
export default function InlineEditPopover({ anchorSelector, title, error, onClose, children }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const place = () => {
      const anchor = document.querySelector<HTMLElement>(anchorSelector);
      const box = boxRef.current;
      if (!anchor || !box) {
        onClose();
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const gutter = 8;
      let top = rect.bottom + gutter;
      if (top + boxRect.height > window.innerHeight - 8) top = Math.max(8, rect.top - boxRect.height - gutter);
      const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - boxRect.width - 8));
      setPosition({ left, top });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchorSelector, onClose, children]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (boxRef.current && event.target instanceof Node && boxRef.current.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest(".dropdown-menu")) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector(".dropdown-menu")) return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onClose]);

  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
  }, []);

  return createPortal(
    <div
      ref={boxRef}
      className={styles.inlinePopover}
      role="dialog"
      aria-label={title}
      style={position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) onClose();
      }}
    >
      <header className={styles.inlinePopoverHeader}>
        <b>{title}</b>
        <span>Enter lưu · Esc đóng</span>
        <button type="button" aria-label="Đóng chỉnh sửa" onClick={onClose}><X size={13} /></button>
      </header>
      <div className={`${styles.inlinePopoverBody} ${styles.inspectorGroup}`}>{children}</div>
      {error ? <p className={styles.inlinePopoverError} role="alert">{error}</p> : null}
    </div>,
    document.body,
  );
}