"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import GlobalSemesterSelector from "@/components/GlobalSemesterSelector";

type Role = "ADMIN" | "MANAGER" | "LECTURER";
type Feature = { label: string; description: string; href: string; keywords: string[]; adminOnly?: boolean; managerAllowed?: boolean };

const features: Feature[] = [
  { label: "Tổng quan", description: "Trang chính và thống kê", href: "/overview", keywords: ["dashboard", "home", "trang chủ"] },
  { label: "Môn học", description: "Chọn không gian môn học", href: "/", keywords: ["workspace", "subject", "chọn môn", "học phần"] },
  { label: "Quản lý môn học", description: "Quản lý nhóm phân loại môn học", href: "/subject-management", keywords: ["nhóm môn", "phân loại môn", "subject category"], adminOnly: true, managerAllowed: true },
  { label: "Học kỳ", description: "Quản lý học kỳ áp dụng cho template và bộ đề", href: "/semesters", keywords: ["semester", "năm học", "học kỳ"], adminOnly: true, managerAllowed: true },
  { label: "Phân công giảng viên", description: "Gán giảng viên vào các môn học được phụ trách", href: "/lecturer-assignments", keywords: ["assign lecturer", "phân môn", "giảng viên", "môn phụ trách"], adminOnly: true, managerAllowed: true },
  { label: "Template đề thi", description: "Tạo và quản lý cấu trúc đề", href: "/templates", keywords: ["template", "mẫu đề", "đề mẫu"] },
  { label: "Loại câu hỏi", description: "Quản lý loại câu hỏi dùng trên toàn hệ thống", href: "/question-formats", keywords: ["moodle", "question type", "loại câu hỏi"], adminOnly: true, managerAllowed: true },
  { label: "Dạng câu hỏi", description: "Cấu hình dạng dùng chung hoặc theo môn học", href: "/question-configurations", keywords: ["question configuration", "configuration", "dạng câu hỏi"], adminOnly: true, managerAllowed: true },
  { label: "Rubric chấm bài", description: "Quản lý tiêu chí chấm bài theo môn học", href: "/rubrics", keywords: ["rubric", "grading", "tiêu chí chấm"], adminOnly: true, managerAllowed: true },
  { label: "Kho câu hỏi", description: "Tìm và quản lý câu hỏi", href: "/questions", keywords: ["ngân hàng câu hỏi", "question bank", "câu hỏi"] },
  { label: "Bộ đề thi", description: "Tạo đề và quản lý vòng đời đề", href: "/exam-forms", keywords: ["đề thi", "exam", "form"] },
  { label: "CLO & Unit", description: "Quản lý chuẩn đầu ra và bài học", href: "/topics", keywords: ["topic", "unit", "chủ đề", "bài học"] },
  { label: "Thư viện audio", description: "Quản lý audio theo môn học", href: "/audio-library", keywords: ["âm thanh", "audio library", "nghe"] },
  { label: "Thư viện hình ảnh", description: "Quản lý hình ảnh theo môn học", href: "/image-library", keywords: ["ảnh", "image", "picture"] },
  { label: "Người dùng", description: "Tài khoản và phân quyền", href: "/users", keywords: ["users", "accounts", "tài khoản"], adminOnly: true },
  { label: "Hoạt động", description: "Nhật ký hoạt động hệ thống", href: "/activity", keywords: ["activity", "log", "nhật ký"], adminOnly: true },
  { label: "Client tích hợp", description: "Quản lý client và API token", href: "/clients", keywords: ["api", "client", "integration", "token"], adminOnly: true },
  { label: "Lịch sử cấp đề", description: "Theo dõi các lần cấp đề", href: "/usage", keywords: ["usage", "history", "lịch sử", "cấp đề"], adminOnly: true },
  { label: "Cài đặt", description: "Cấu hình hệ thống", href: "/settings", keywords: ["settings", "configuration", "cấu hình"], adminOnly: true },
];

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("vi").trim();
}

export default function GlobalFeatureSearch({ role, hideSemesterSelector = false }: { role: Role; hideSemesterSelector?: boolean }) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const availableFeatures = useMemo(() => features.filter((feature) => !feature.adminOnly || role === "ADMIN" || (role === "MANAGER" && feature.managerAllowed)), [role]);
  const matches = useMemo(() => {
    const needle = normalize(query);
    const filtered = needle
      ? availableFeatures.filter((feature) => normalize([feature.label, feature.description, ...feature.keywords].join(" ")).includes(needle))
      : availableFeatures;
    return filtered.slice(0, 8);
  }, [availableFeatures, query]);

  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    const onOutsideClick = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onShortcut);
    document.addEventListener("mousedown", onOutsideClick);
    return () => {
      window.removeEventListener("keydown", onShortcut);
      document.removeEventListener("mousedown", onOutsideClick);
    };
  }, []);

  function navigateTo(feature: Feature | undefined) {
    if (!feature) return;
    setOpen(false);
    setQuery("");
    router.push(feature.href);
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => matches.length ? (index + 1) % matches.length : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => matches.length ? (index - 1 + matches.length) % matches.length : 0);
    } else if (event.key === "Enter") {
      event.preventDefault();
      navigateTo(matches[activeIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  return (
    <div className="global-header-controls">
      {!hideSemesterSelector && <GlobalSemesterSelector />}
      <div className="global-search-wrap" ref={wrapperRef}>
      <label className={`global-search${open ? " global-search-open" : ""}`}>
        <Search size={15} aria-hidden="true" />
        <input
          ref={inputRef}
          aria-label="Tìm tính năng"
          aria-autocomplete="list"
          aria-controls="global-feature-results"
          aria-expanded={open}
          autoComplete="off"
          placeholder="Tìm tính năng..."
          role="combobox"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
          onKeyDown={onInputKeyDown}
        />
        <kbd>Ctrl K</kbd>
      </label>
      {open && <div className="global-search-results" id="global-feature-results" role="listbox" aria-label="Tính năng">
        {matches.length ? <>
          <div className="global-search-heading">{query.trim() ? "TÍNH NĂNG PHÙ HỢP" : "ĐI ĐẾN TÍNH NĂNG"}</div>
          {matches.map((feature, index) => <button
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`global-search-result${index === activeIndex ? " selected" : ""}`}
            key={feature.href}
            onMouseEnter={() => setActiveIndex(index)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => navigateTo(feature)}
          ><span><b>{feature.label}</b><small>{feature.description}</small></span><ArrowRight size={15} aria-hidden="true" /></button>)}
          <div className="global-search-footer"><span>Dùng ↑ ↓ để chọn</span><span>Enter để mở</span></div>
        </> : <div className="global-search-empty"><Search size={17} /><span>Không tìm thấy tính năng phù hợp.</span></div>}
      </div>}
      </div>
    </div>
  );
}
