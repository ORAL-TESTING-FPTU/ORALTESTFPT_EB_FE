"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

const weekDays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const dateFormatter = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
const monthFormatter = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" });

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

function toDateValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function sameDay(left: Date | null, right: Date) {
  return Boolean(left && left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate());
}

export default function DatePicker({ value, onChange, ariaLabel }: { value: string; onChange: (value: string) => void; ariaLabel: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLElement>(null);
  const selectedDate = parseDate(value);
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => new Date().getMonth());
  const [visibleYear, setVisibleYear] = useState(() => new Date().getFullYear());
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({});

  const positionPopover = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(292, window.innerWidth - 24);
    const height = 330;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const below = rect.bottom + 8;
    const top = below + height <= window.innerHeight - 12 ? below : Math.max(12, rect.top - height - 8);
    setPopoverStyle({ left, top, width });
  }, []);

  useEffect(() => {
    if (!open) return;
    const reposition = () => window.requestAnimationFrame(positionPopover);
    reposition();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, positionPopover]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(visibleYear, visibleMonth, 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => new Date(visibleYear, visibleMonth, index - mondayOffset + 1));
  }, [visibleMonth, visibleYear]);

  function changeMonth(amount: number) {
    const next = new Date(visibleYear, visibleMonth + amount, 1);
    setVisibleMonth(next.getMonth());
    setVisibleYear(next.getFullYear());
  }

  function openCalendar() {
    if (open) {
      setOpen(false);
      return;
    }
    const initialMonth = selectedDate ?? new Date();
    setVisibleMonth(initialMonth.getMonth());
    setVisibleYear(initialMonth.getFullYear());
    positionPopover();
    setOpen(true);
  }

  return <div className="date-picker" ref={rootRef}>
    <button ref={triggerRef} className="date-picker-trigger" type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} onClick={openCalendar}>
      <span className={selectedDate ? "" : "date-picker-placeholder"}>{selectedDate ? dateFormatter.format(selectedDate) : "dd/mm/yyyy"}</span>
      <CalendarDays size={15} aria-hidden="true" />
    </button>
    {open && typeof document !== "undefined" && createPortal(<section ref={popoverRef} className="date-picker-popover" style={popoverStyle} role="dialog" aria-label={ariaLabel}>
      <header className="date-picker-header">
        <button type="button" aria-label="Tháng trước" onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
        <b>{monthFormatter.format(new Date(visibleYear, visibleMonth, 1))}</b>
        <button type="button" aria-label="Tháng sau" onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
      </header>
      <div className="date-picker-weekdays" aria-hidden="true">{weekDays.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="date-picker-days">
        {calendarDays.map((date) => {
          const isSelected = sameDay(selectedDate, date);
          const isToday = sameDay(new Date(), date);
          const inMonth = date.getMonth() === visibleMonth;
          const dayClass = ["date-picker-day", !inMonth && "outside-month", isToday && "is-today", isSelected && "is-selected"].filter(Boolean).join(" ");
          return <button key={toDateValue(date)} type="button" className={dayClass} aria-label={date.toLocaleDateString("vi-VN", { dateStyle: "full" })} aria-pressed={isSelected} onClick={() => { onChange(toDateValue(date)); setVisibleMonth(date.getMonth()); setVisibleYear(date.getFullYear()); setOpen(false); }}>{date.getDate()}</button>;
        })}
      </div>
      <footer className="date-picker-footer"><button type="button" className="date-picker-clear" onClick={() => { onChange(""); setOpen(false); }}>Xóa ngày</button><button type="button" className="date-picker-today" onClick={() => { const today = new Date(); onChange(toDateValue(today)); setVisibleMonth(today.getMonth()); setVisibleYear(today.getFullYear()); setOpen(false); }}>Hôm nay</button></footer>
    </section>, document.body)}
  </div>;
}
