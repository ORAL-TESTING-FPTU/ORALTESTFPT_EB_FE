"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import {
  Activity, ArrowDownWideNarrow, ArrowUpRight, Boxes, ChevronDown,
  ChevronLeft, ChevronRight, Clock3, FileQuestion, Filter, Plus, Search, Settings2,
  SlidersHorizontal, Sparkles, Target, Trash2, X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { clearSessionAccount, getCachedSessionAccount, getSessionAccount } from "@/lib/session";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import NotificationBell from "@/components/NotificationBell";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { labelForSkill, toQuestion, type BankSection, type BankUnit, type Difficulty, type ExamFormDetail, type ExamFormListResponse, type ExamFormSummary, type ItemType, type Question, type ResponseMode, type SkillTag } from "@/lib/questions";

const difficultyText: Record<Difficulty, string> = {
  EASY: "Dễ", AVERAGE: "Trung bình", CHALLENGING: "Nâng cao",
};

const typeOptions = ["Tất cả dạng", "Điền từ", "Câu hỏi", "Bài viết", "Tái hiện", "Đóng vai", "Phỏng vấn"];
const skillOptions: DropdownOption[] = [
  { value: "READING", label: "Reading" }, { value: "LISTENING", label: "Listening" },
  { value: "INTEGRATED", label: "Integrated" }, { value: "VOCABULARY", label: "Vocabulary" },
  { value: "GRAMMAR", label: "Grammar" }, { value: "WRITING", label: "Writing" }, { value: "SPEAKING", label: "Speaking" },
];
const responseModeOptions: DropdownOption[] = [{ value: "WRITE", label: "Viết" }, { value: "SPEAK_ALOUD", label: "Nói" }];
const difficultyOptions: DropdownOption[] = [
  { value: "EASY", label: "Dễ" }, { value: "AVERAGE", label: "Trung bình" }, { value: "CHALLENGING", label: "Nâng cao" },
];

function getErrorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không thể kết nối đến API.";
}

function typeFromLabel(label: string): ItemType {
  const types: Record<string, ItemType> = {
    "Điền từ": "BLANK", "Câu hỏi": "QUESTION", "Bài viết": "WRITING", "Tái hiện": "REPRODUCTION", "Đóng vai": "ROLE_PLAY", "Phỏng vấn": "FOLLOW_UP",
  };
  return types[label] ?? "QUESTION";
}

export default function Home() {
  const router = useRouter();
  const [account, setAccount] = useState(() => getCachedSessionAccount());
  const [questions, setQuestions] = useState<Question[]>([]);
  const [forms, setForms] = useState<ExamFormSummary[]>([]);
  const [selectedForm, setSelectedForm] = useState<ExamFormDetail | null>(null);
  const [sections, setSections] = useState<BankSection[]>([]);
  const [units, setUnits] = useState<BankUnit[]>([]);
  const [apiState, setApiState] = useState<"loading" | "connected" | "empty" | "error">("loading");
  const [apiError, setApiError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("Tất cả phần");
  const [type, setType] = useState("Tất cả dạng");
  const [difficulty, setDifficulty] = useState("Tất cả mức độ");
  const [modalQuestion, setModalQuestion] = useState<Question | null | "new">(null);
  const [showFilters, setShowFilters] = useState(false);
  const [pendingDeleteQuestion, setPendingDeleteQuestion] = useState<Question | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState(false);
  const [notice, setNotice] = useState("");

  const loadForm = useCallback(async (formId: number) => {
    const detail = await apiFetch<ExamFormDetail>(`/api/v1/exam-forms/${formId}`);
    const nextSections = detail.parts.flatMap((part) => part.sections);
    const nextUnits = Array.from(new Map(detail.parts.flatMap((part) => part.units.map(({ unit }) => [unit.id, unit] as const))).values());
    setSelectedForm(detail);
    setSections(nextSections);
    setUnits(nextUnits);
    setQuestions(nextSections.flatMap((section) => section.items.map((item) => toQuestion(item, section))));
    setApiState("connected");
    setApiError("");
    setSection("Tất cả phần");
  }, []);

  const loadBank = useCallback(async () => {
    setApiState("loading");
    setApiError("");
    try {
      const currentAccount = await getSessionAccount();
      setAccount(currentAccount);
      const result = await apiFetch<ExamFormListResponse>("/api/v1/exam-forms?page=1&limit=100");
      setForms(result.data);
      if (result.data.length === 0) {
        setSelectedForm(null);
        setSections([]);
        setUnits([]);
        setQuestions([]);
        setApiState("empty");
        return;
      }
      const preferred = result.data.find((form) => form.courseCode === "PEN401") ?? result.data[0];
      await loadForm(preferred.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setApiState("error");
      setApiError(getErrorMessage(error));
    }
  }, [loadForm, router]);

  useEffect(() => {
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("oralbank:unauthorized", onUnauthorized);
    const timer = window.setTimeout(() => { void loadBank(); }, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("oralbank:unauthorized", onUnauthorized);
    };
  }, [loadBank, router]);

  const filteredQuestions = useMemo(() => questions.filter((question) => {
    const textMatch = `${question.prompt} ${question.number} ${question.skill} ${question.unit}`.toLowerCase().includes(query.toLowerCase());
    const sectionMatch = section === "Tất cả phần" || question.section === section;
    const typeMatch = type === "Tất cả dạng" || question.typeLabel === type;
    const difficultyMatch = difficulty === "Tất cả mức độ" || question.difficulty === difficulty;
    return textMatch && sectionMatch && typeMatch && difficultyMatch;
  }), [questions, query, section, type, difficulty]);

  const sectionFilterOptions = ["Tất cả phần", ...Array.from(new Set(sections.map((item) => item.code)))];
  const activeFilterCount = [section !== "Tất cả phần", type !== "Tất cả dạng", difficulty !== "Tất cả mức độ"].filter(Boolean).length;

  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedForm) return;
    setIsSaving(true);
    const form = new FormData(event.currentTarget);
    const existing = modalQuestion && modalQuestion !== "new" ? modalQuestion : null;
    try {
      const sectionCode = String(form.get("section"));
      const selectedSection = existing ? sections.find((item) => item.id === existing.sectionId) : sections.find((item) => item.code === sectionCode);
      if (!selectedSection) throw new Error("Chưa có section phù hợp để lưu câu hỏi.");
      const unitNo = Number(form.get("unit"));
      const unitId = units.find((unit) => unit.unitNo === unitNo)?.id ?? null;
      const label = String(form.get("typeLabel"));
      const answer = String(form.get("answer") ?? "").trim();
      const body = {
        itemNo: existing?.itemNo ?? Math.max(0, ...questions.filter((question) => question.sectionId === selectedSection.id).map((question) => question.itemNo)) + 1,
        type: typeFromLabel(label),
        skillTag: String(form.get("skill")) as SkillTag,
        responseMode: String(form.get("responseMode")) as ResponseMode,
        promptText: String(form.get("prompt")),
        maxPoints: Number(form.get("points")),
        difficulty: String(form.get("difficulty")) as Difficulty,
        unitId,
        questionType: existing?.questionType ?? null,
        blankPrefix: existing?.blankPrefix ?? null,
        blankLength: existing?.blankLength ?? null,
        wordTarget: existing?.wordTarget ?? null,
        responseTimeSec: existing?.responseTimeSec ?? null,
        target: existing?.target ?? null,
        scoringRuleId: existing?.scoringRuleId ?? null,
      };
      const saved = existing
        ? await apiFetch<{ id: number }>(`/api/v1/items/${existing.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await apiFetch<{ id: number }>(`/api/v1/sections/${selectedSection.id}/items`, { method: "POST", body: JSON.stringify(body) });

      if (existing?.answerKeyId) {
        if (answer) await apiFetch(`/api/v1/answer-keys/${existing.answerKeyId}`, { method: "PATCH", body: JSON.stringify({ fullMarkAnswer: answer }) });
        else await apiFetch(`/api/v1/answer-keys/${existing.answerKeyId}`, { method: "DELETE" });
      } else if (answer) {
        await apiFetch(`/api/v1/items/${saved.id}/answer-keys`, { method: "POST", body: JSON.stringify({ fullMarkAnswer: answer }) });
      }

      await loadForm(selectedForm.id);
      setModalQuestion(null);
      setNotice(existing ? "Đã cập nhật câu hỏi trên BE." : "Đã thêm câu hỏi vào BE.");
      window.setTimeout(() => setNotice(""), 3000);
    } catch (error) {
      await loadForm(selectedForm.id).catch(() => undefined);
      setApiError(getErrorMessage(error));
      setNotice(`Không lưu được: ${getErrorMessage(error)}`);
      window.setTimeout(() => setNotice(""), 5000);
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteQuestion(question: Question) {
    setDeletingQuestion(true);
    try {
      await apiFetch(`/api/v1/items/${question.id}`, { method: "DELETE" });
      if (selectedForm) await loadForm(selectedForm.id);
      setNotice(`Đã xóa ${question.number} khỏi BE.`);
      window.setTimeout(() => setNotice(""), 3000);
    } catch (error) {
      setApiError(getErrorMessage(error));
      setNotice(`Không xóa được: ${getErrorMessage(error)}`);
      window.setTimeout(() => setNotice(""), 5000);
    } finally {
      setDeletingQuestion(false);
      setPendingDeleteQuestion(null);
    }
  }

  async function logout() {
    try {
      await apiFetch<void>("/api/session/logout", { method: "POST" });
    } finally {
      clearSessionAccount();
      router.replace("/login");
      router.refresh();
    }
  }

  const initials = account?.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "U";

  return (
    <div className="app-shell">
      <WorkspaceSidebar account={account} active="questions" questionCount={questions.length} onLogout={() => void logout()} />

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><b>Kho câu hỏi</b></div>
          <div className="topbar-actions">
            <label className="global-search"><Search size={15} /><input aria-label="Tìm nhanh" placeholder="Tìm nhanh..." /><kbd>⌘ K</kbd></label>
            <NotificationBell role={account?.role ?? ""} email={account?.email ?? ""} />
            <div className="top-avatar" title={account?.fullName}>{initials}</div>
          </div>
        </header>

        <div className="content-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" />PEN401 <span className="eyebrow-separator">/</span> QUẢN LÝ NỘI DUNG</div>
              <h1>Kho câu hỏi</h1>
              <p>Quản lý, phân loại và chuẩn hóa ngân hàng câu hỏi cho các bài thi oral.</p>
            </div>
            <div className="heading-actions">
              {forms.length > 1 && <DropdownSelect
                className="dropdown-form-picker"
                ariaLabel="Chọn bộ đề"
                value={String(selectedForm?.id ?? "")}
                options={forms.map((form) => ({ value: String(form.id), label: `${form.courseCode} · ${form.formNo}` }))}
                onChange={(value) => { void loadForm(Number(value)).catch((error) => { setApiState("error"); setApiError(getErrorMessage(error)); }); }}
              />}
              <button className="secondary-button"><Clock3 size={15} />Lịch sử thay đổi</button>
              <button className="primary-button" onClick={() => setModalQuestion("new")} disabled={apiState !== "connected" || sections.length === 0}><Plus size={17} />Tạo câu hỏi</button>
            </div>
          </div>

          <div className="demo-banner"><div className="demo-badge"><Sparkles size={14} /> KẾT NỐI BACKEND</div><span>{selectedForm ? `${selectedForm.title} · Dữ liệu được tải trực tiếp từ PostgreSQL qua API.` : apiState === "empty" ? "Backend chưa có bộ đề nào." : "Đang tải kho câu hỏi từ backend."}</span><button onClick={() => { void loadBank(); }}><span className={`connection-dot ${apiState === "connected" ? "online" : apiState === "error" ? "offline" : ""}`} />{apiState === "connected" ? "API đã kết nối" : apiState === "loading" ? "Đang kết nối" : apiState === "empty" ? "Chưa có dữ liệu" : "Thử kết nối lại"}<ArrowUpRight size={13} /></button></div>
          {apiError && <div className="api-error" role="alert">{apiError}</div>}

          <section className="stats-grid" aria-label="Thống kê kho câu hỏi">
            <article className="stat-card"><div className="stat-top"><span>Tổng câu hỏi</span><span className="stat-icon violet"><FileQuestion size={17} /></span></div><div className="stat-value">{questions.length}<span className="stat-unit">câu</span></div><div className="stat-foot"><span>{selectedForm?.formNo ?? "Chưa chọn bộ đề"}</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>Dạng câu hỏi</span><span className="stat-icon blue"><Target size={17} /></span></div><div className="stat-value">{new Set(questions.map((question) => question.type)).size}<span className="stat-unit">dạng</span></div><div className="stat-foot"><span>Trắc nghiệm, tự luận & nói</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>Phân bổ kỹ năng</span><span className="stat-icon mint"><Activity size={17} /></span></div><div className="stat-value">{new Set(questions.map((question) => question.skill)).size}<span className="stat-unit">nhóm</span></div><div className="stat-foot"><span>Reading, Listening, Speaking...</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>Đơn vị học tập</span><span className="stat-icon amber"><Boxes size={17} /></span></div><div className="stat-value">{new Set(questions.map((question) => question.unit)).size}<span className="stat-unit">unit</span></div><div className="stat-foot"><span>Được gắn vào câu hỏi mẫu</span></div></article>
          </section>

          <section className="question-panel">
            <div className="panel-heading">
              <div><div className="panel-title-line"><h2>Danh sách câu hỏi</h2><span className="count-pill">{filteredQuestions.length}</span></div><p>Nội dung mẫu được dựng theo cấu trúc đề PEN401.</p></div>
              <div className="panel-tools"><label className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo nội dung, kỹ năng..." /></label><button className={`filter-button ${showFilters ? "selected" : ""}`} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={16} />Bộ lọc{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</button><button className="sort-button" aria-label="Sắp xếp"><ArrowDownWideNarrow size={16} /></button></div>
            </div>
            {showFilters && <div className="filter-row">
              <label><span>Phần thi</span><DropdownSelect className="dropdown-filter" ariaLabel="Lọc theo phần thi" value={section} options={sectionFilterOptions.map((option) => ({ value: option, label: option === "Tất cả phần" ? option : `Phần ${option}` }))} onChange={setSection} /></label>
              <label><span>Dạng câu hỏi</span><DropdownSelect className="dropdown-filter" ariaLabel="Lọc theo dạng câu hỏi" value={type} options={typeOptions.map((option) => ({ value: option, label: option }))} onChange={setType} /></label>
              <label><span>Độ khó</span><DropdownSelect className="dropdown-filter" ariaLabel="Lọc theo độ khó" value={difficulty} options={[{ value: "Tất cả mức độ", label: "Tất cả mức độ" }, ...difficultyOptions]} onChange={setDifficulty} /></label>
              <button className="reset-filter" onClick={() => { setSection("Tất cả phần"); setType("Tất cả dạng"); setDifficulty("Tất cả mức độ"); }}>Xóa bộ lọc</button><span className="filter-icon"><Filter size={15} /> Lọc danh sách</span>
            </div>}
            <div className="section-tabs" role="tablist" aria-label="Lọc theo phần thi">{sectionFilterOptions.map((option) => <button key={option} role="tab" aria-selected={section === option} className={section === option ? "tab-active" : ""} onClick={() => setSection(option)}>{option === "Tất cả phần" ? "Tất cả" : `Phần ${option}`}</button>)}</div>
            <div className="table-scroll"><table className="mobile-card-table question-table"><thead><tr><th className="check-col"><input type="checkbox" aria-label="Chọn tất cả" /></th><th>CÂU HỎI <ChevronDown size={12} /></th><th>DẠNG</th><th>KỸ NĂNG</th><th>UNIT</th><th>ĐỘ KHÓ</th><th>ĐIỂM</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>
              {filteredQuestions.map((question) => <tr key={question.id}><td className="check-col"><input type="checkbox" aria-label={`Chọn ${question.number}`} /></td><td><button className="question-cell" onClick={() => setModalQuestion(question)}><span className={`question-icon ${question.type.toLowerCase()}`}><FileQuestion size={16} /></span><span><b>{question.prompt}</b><small>{question.number} <span>·</span> {selectedForm?.formNo ?? ""} <span>·</span> Phần {question.section}</small></span></button></td><td><span className={`type-pill ${question.type.toLowerCase()}`}>{question.typeLabel}</span></td><td><span className="skill-label"><i className={`skill-dot ${question.skill.toLowerCase()}`} />{labelForSkill(question.skill)}</span></td><td><span className="unit-chip">{question.unit === null ? "—" : `U${question.unit}`}</span></td><td>{question.difficulty ? <span className={`difficulty ${question.difficulty.toLowerCase()}`}><i />{difficultyText[question.difficulty]}</span> : <span className="muted">—</span>}</td><td><b className="points">{question.points}</b><span className="point-unit"> điểm</span></td><td><div className="row-actions"><button aria-label={`Sửa ${question.number}`} onClick={() => setModalQuestion(question)}><Settings2 size={15} /></button><button aria-label={`Xóa ${question.number}`} onClick={() => setPendingDeleteQuestion(question)}><Trash2 size={15} /></button></div></td></tr>)}
              {filteredQuestions.length === 0 && <tr><td colSpan={8}><div className="empty-state"><Search size={20} /><b>{apiState === "loading" ? "Đang tải câu hỏi từ BE..." : apiState === "empty" ? "Backend chưa có bộ đề thi" : apiState === "error" ? "Không lấy được dữ liệu từ BE" : "Không tìm thấy câu hỏi"}</b><span>{apiState === "empty" ? "Hãy chạy seed Form 01 trong repo BE để nạp dữ liệu mẫu." : apiState === "error" ? "Kiểm tra BE, database và cấu hình API_PROXY_TARGET." : "Thử đổi từ khóa hoặc xóa bộ lọc đang dùng."}</span></div></td></tr>}
            </tbody></table></div>
            <div className="table-footer"><span>Hiển thị <b>{filteredQuestions.length === 0 ? 0 : 1}–{filteredQuestions.length}</b> trong <b>{filteredQuestions.length}</b> câu hỏi</span><div className="pagination"><button aria-label="Trang trước" disabled><ChevronLeft size={15} /></button><button className="page-current">1</button><button aria-label="Trang tiếp theo" disabled><ChevronRight size={15} /></button><span>Trang 1 / 1</span></div></div>
          </section>

          <footer className="page-footer"><span>© 2026 OralBank <i /> PEN401 Academic Workspace</span><span><span className={`footer-status ${apiState === "connected" ? "online" : ""}`} />{apiState === "connected" ? "Dữ liệu trực tiếp từ BE" : "Kết nối backend"}<span className="footer-divider">·</span>{selectedForm?.formNo ?? "Chưa chọn bộ đề"}</span></footer>
        </div>
      </main>

      {modalQuestion !== null && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalQuestion(null); }}>
          <form className="question-modal" onSubmit={saveQuestion}>
            <div className="modal-header">
              <div><span className="modal-kicker">{modalQuestion === "new" ? "THÊM VÀO KHO ĐỀ" : `CHỈNH SỬA · ${modalQuestion.number}`}</span><h2>{modalQuestion === "new" ? "Tạo câu hỏi mới" : "Cập nhật câu hỏi"}</h2><p>Thay đổi sẽ được lưu trực tiếp vào backend.</p></div>
              <button type="button" className="icon-button" onClick={() => setModalQuestion(null)} aria-label="Đóng"><X size={18} /></button>
            </div>
            <div className="form-grid">
              <label className="form-full">Nội dung câu hỏi<textarea name="prompt" required rows={3} defaultValue={modalQuestion !== "new" ? modalQuestion.prompt : ""} placeholder="Nhập nội dung câu hỏi..." /></label>
              <label>Dạng câu hỏi<DropdownSelect name="typeLabel" ariaLabel="Dạng câu hỏi" className="dropdown-field" defaultValue={modalQuestion !== "new" ? modalQuestion.typeLabel : "Câu hỏi"} options={typeOptions.slice(1).map((option) => ({ value: option, label: option }))} /></label>
              <label>Kỹ năng<DropdownSelect name="skill" ariaLabel="Kỹ năng" className="dropdown-field" defaultValue={modalQuestion !== "new" ? modalQuestion.skill : "READING"} options={skillOptions} /></label>
              <label>Phương thức trả lời<DropdownSelect name="responseMode" ariaLabel="Phương thức trả lời" className="dropdown-field" defaultValue={modalQuestion !== "new" ? modalQuestion.responseMode : "WRITE"} options={responseModeOptions} /></label>
              <label>Phần thi<DropdownSelect name="section" ariaLabel="Phần thi" className="dropdown-field" defaultValue={modalQuestion !== "new" ? modalQuestion.section : section !== "Tất cả phần" ? section : sections[0]?.code ?? ""} options={sections.map((item) => ({ value: item.code, label: `Phần ${item.code} · ${item.title}` }))} disabled={modalQuestion !== "new"} /></label>
              <label>Unit<DropdownSelect name="unit" ariaLabel="Unit" className="dropdown-field" defaultValue={modalQuestion !== "new" ? String(modalQuestion.unit ?? "") : String(units[0]?.unitNo ?? "")} options={[{ value: "", label: "Không gắn Unit" }, ...units.map((unit) => ({ value: String(unit.unitNo), label: `Unit ${unit.unitNo} · ${unit.unitName}` }))]} /></label>
              <label>Độ khó<DropdownSelect name="difficulty" ariaLabel="Độ khó" className="dropdown-field" defaultValue={modalQuestion !== "new" ? modalQuestion.difficulty ?? "AVERAGE" : "AVERAGE"} options={difficultyOptions} /></label>
              <label>Điểm tối đa<input name="points" type="number" min="0" step="0.5" required defaultValue={modalQuestion !== "new" ? modalQuestion.points : 1} /></label>
              <label className="form-full">Đáp án / hướng dẫn chấm<textarea name="answer" rows={2} defaultValue={modalQuestion !== "new" ? modalQuestion.answer : ""} placeholder="Nhập đáp án hoặc tiêu chí chấm..." /></label>
            </div>
            <div className="modal-footer"><button type="button" className="secondary-button" onClick={() => setModalQuestion(null)}>Hủy</button><button type="submit" className="primary-button" disabled={isSaving}><Plus size={16} />{isSaving ? "Đang lưu..." : modalQuestion === "new" ? "Thêm câu hỏi" : "Lưu thay đổi"}</button></div>
          </form>
        </div>
      )}
      {pendingDeleteQuestion && <ConfirmDeleteDialog title="Xóa câu hỏi khỏi bộ đề?" subject={`Câu ${pendingDeleteQuestion.number}`} detail={pendingDeleteQuestion.prompt} description="Câu hỏi này sẽ bị gỡ khỏi bộ đề hiện tại." warning="Nội dung câu hỏi và đáp án mẫu đã lưu trong bộ đề sẽ bị xóa." confirmLabel="Xóa câu hỏi" busy={deletingQuestion} onCancel={() => setPendingDeleteQuestion(null)} onConfirm={() => void deleteQuestion(pendingDeleteQuestion)} />}
      {notice && <div className="toast"><Sparkles size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={15} /></button></div>}
    </div>
  );
}
