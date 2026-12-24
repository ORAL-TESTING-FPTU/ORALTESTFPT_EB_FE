"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "@/lib/icons";

export type DropdownOption = { value: string; label: string };

type DropdownSelectProps = {
  value?: string;
  defaultValue?: string;
  values?: string[];
  defaultValues?: string[];
  multiple?: boolean;
  options: DropdownOption[];
  onChange?: (value: string) => void;
  onValuesChange?: (values: string[]) => void;
  ariaLabel: string;
  name?: string;
  className?: string;
  disabled?: boolean;
  placeholder?: string;
  matchTriggerWidth?: boolean;
  searchable?: boolean;
};

type MenuPosition = { left: number; top: number; width: number; maxHeight: number; placement: "top" | "bottom" };

export default function DropdownSelect({
  value,
  defaultValue,
  values,
  defaultValues,
  multiple = false,
  options,
  onChange,
  onValuesChange,
  ariaLabel,
  name,
  className = "",
  disabled = false,
  placeholder = "Chọn một mục",
  matchTriggerWidth = false,
  searchable = false,
}: DropdownSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [internalValue, setInternalValue] = useState(defaultValue ?? options[0]?.value ?? "");
  const [internalValues, setInternalValues] = useState(defaultValues ?? []);
  const currentValue = value ?? internalValue;
  const currentValues = values ?? internalValues;
  const [activeIndex, setActiveIndex] = useState(Math.max(0, options.findIndex((option) => option.value === currentValue)));
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const listId = useId();
  const normalizedQuery = query.trim().toLocaleLowerCase("vi");
  const visibleOptions = searchable && normalizedQuery ? options.filter((option) => option.label.toLocaleLowerCase("vi").includes(normalizedQuery)) : options;
  const selectedOption = options.find((option) => option.value === currentValue);
  const selectedLabels = currentValues.map((selected) => options.find((option) => option.value === selected)?.label).filter((label): label is string => Boolean(label));
  const triggerLabel = multiple
    ? selectedLabels.length > 2 ? `${selectedLabels.length} mục đã chọn` : selectedLabels.join(", ")
    : selectedOption?.label;

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportGutter = 12;
    const viewportWidth = window.innerWidth - viewportGutter * 2;
    const width = matchTriggerWidth
      ? Math.min(rect.width, viewportWidth)
      : Math.min(Math.max(rect.width, 220), 360, viewportWidth);
    const left = Math.max(viewportGutter, Math.min(rect.left, window.innerWidth - width - viewportGutter));
    const estimatedHeight = Math.min(visibleOptions.length * 35 + (searchable ? 48 : 12), 244);
    const spaceBelow = window.innerHeight - rect.bottom - viewportGutter;
    const spaceAbove = rect.top - viewportGutter;
    const placement = spaceBelow < estimatedHeight && spaceAbove > spaceBelow ? "top" : "bottom";
    const availableSpace = placement === "top" ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(96, Math.min(244, availableSpace - 8));
    const top = placement === "top"
      ? Math.max(viewportGutter, rect.top - Math.min(estimatedHeight, maxHeight) - 6)
      : Math.min(window.innerHeight - maxHeight - viewportGutter, rect.bottom + 6);
    setMenuPosition({ left, top, width, maxHeight, placement });
  }, [matchTriggerWidth, visibleOptions.length, searchable]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const reposition = () => updateMenuPosition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updateMenuPosition]);

  function focusOption(index: number) {
    const boundedIndex = Math.min(Math.max(index, 0), visibleOptions.length - 1);
    setActiveIndex(boundedIndex);
    requestAnimationFrame(() => optionRefs.current[boundedIndex]?.focus());
  }

  function openMenu(focusSelected: boolean) {
    if (disabled || options.length === 0) return;
    setQuery("");
    const selectedIndex = visibleOptions.findIndex((option) => multiple ? currentValues.includes(option.value) : option.value === currentValue);
    const nextIndex = selectedIndex < 0 ? 0 : selectedIndex;
    setActiveIndex(nextIndex);
    updateMenuPosition();
    setOpen(true);
    if (focusSelected) requestAnimationFrame(() => optionRefs.current[nextIndex]?.focus());
  }

  function choose(option: DropdownOption) {
    if (multiple) {
      const nextValues = currentValues.includes(option.value)
        ? currentValues.filter((selected) => selected !== option.value)
        : [...currentValues, option.value];
      if (values === undefined) setInternalValues(nextValues);
      onValuesChange?.(nextValues);
      return;
    }
    if (value === undefined) setInternalValue(option.value);
    onChange?.(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (!open) openMenu(true);
      else focusOption(activeIndex + (event.key === "ArrowUp" ? -1 : 1));
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" && (event.target as HTMLElement).tagName === "INPUT") {
      event.preventDefault();
      if (visibleOptions[activeIndex]) choose(visibleOptions[activeIndex]);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusOption(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusOption(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(visibleOptions.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div className={`dropdown ${className} ${open ? "is-open" : ""}`} ref={rootRef}>
      {name && (multiple
        ? currentValues.map((selected) => <input key={selected} type="hidden" name={name} value={selected} disabled={disabled} />)
        : <input type="hidden" name={name} value={currentValue} disabled={disabled} />)}
      <button
        ref={triggerRef}
        type="button"
        className="dropdown-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => open ? setOpen(false) : openMenu(false)}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={multiple ? selectedLabels.length === 0 ? "dropdown-placeholder" : "" : !selectedOption ? "dropdown-placeholder" : ""}>{triggerLabel || placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && menuPosition && createPortal(<div
        ref={menuRef}
        className={`dropdown-menu ${menuPosition.placement === "top" ? "opens-above" : ""}`}
        id={listId}
        role="listbox"
        aria-label={ariaLabel}
        aria-multiselectable={multiple || undefined}
        onKeyDown={onListKeyDown}
        style={{ left: menuPosition.left, top: menuPosition.top, width: menuPosition.width, maxHeight: menuPosition.maxHeight }}
      >
        {searchable && <div className="dropdown-search-bar"><input className="dropdown-search" autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }} placeholder="Tìm kiếm…" aria-label={`Tìm trong ${ariaLabel}`} /></div>}
        {visibleOptions.length === 0 && <div className="dropdown-empty">Không có mục phù hợp.</div>}
        {visibleOptions.map((option, index) => {
          const selected = multiple ? currentValues.includes(option.value) : option.value === currentValue;
          const active = index === activeIndex;
          return <button
            key={`${option.value}-${option.label}`}
            ref={(element) => { optionRefs.current[index] = element; }}
            type="button"
            role="option"
            aria-selected={selected}
            tabIndex={active ? 0 : -1}
            className={`dropdown-option ${selected ? "selected" : ""} ${active ? "active" : ""}`}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(option)}
          >
            <span>{option.label}</span>
            {selected && <Check size={14} aria-hidden="true" />}
          </button>;
        })}
      </div>, document.body)}
    </div>
  );
}
