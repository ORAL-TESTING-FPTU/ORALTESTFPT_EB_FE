"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AudioLines, Image as ImageIcon, Plus, Power, Tags } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";

type QuestionFormat = { id: number; subjectId: number; groupId: number; code: string; label: string; responseMode: "SPEAK_ALOUD" | "WRITE"; requiresImage: boolean; requiresAudio: boolean; isActive: boolean };
type FormatGroup = { id: number; subjectId: number; code: string; label: string; orderNo: number; isActive: boolean; formats: QuestionFormat[] };
const errorMessage = (error: unknown) => error instanceof ApiError || error instanceof Error ? error.message : "Không tải được danh mục dạng câu hỏi.";

export default function QuestionFormatsPage() {
  const { current } = useSubjectWorkspace();
  const [groups, setGroups] = useState<FormatGroup[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!current) return;
    try { setError(""); setGroups(await apiFetch<FormatGroup[]>(`/api/v1/question-formats?subjectId=${current.id}`)); }
    catch (cause) { setError(errorMessage(cause)); }
  }, [current]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!current) return;
    const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError(""); setNotice("");
    try {
      await apiFetch("/api/v1/question-format-groups", { method: "POST", body: JSON.stringify({ subjectId: current.id, code: String(data.get("code")).trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_"), label: String(data.get("label")).trim(), orderNo: groups.length }) });
      form.reset(); setNotice("Đã tạo nhóm dạng câu hỏi."); await load();
    } catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  }
  async function createFormat(event: FormEvent<HTMLFormElement>, group: FormatGroup) {
    event.preventDefault(); if (!current) return;
    const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError(""); setNotice("");
    try {
      await apiFetch("/api/v1/question-formats", { method: "POST", body: JSON.stringify({ subjectId: current.id, groupId: group.id, code: String(data.get("code")).trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_"), label: String(data.get("label")).trim(), responseMode: data.get("responseMode"), requiresImage: data.has("requiresImage"), requiresAudio: data.has("requiresAudio") }) });
      form.reset(); setNotice("Đã tạo dạng con và quy định format trả lời."); await load();
    } catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  }
  async function disable(path: string, label: string) {
    setBusy(true); setError(""); setNotice("");
    try { await apiFetch<void>(path, { method: "DELETE" }); setNotice(`Đã ngừng sử dụng ${label}.`); await load(); }
    catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  }

  return <WorkspacePageFrame active="question-formats" title="Dạng câu hỏi">
    {() => <div className="content-wrap question-formats-page">
      <header className="page-heading question-formats-heading"><div><span className="eyebrow">THIẾT LẬP THEO MÔN HỌC</span><h1>Danh mục dạng câu hỏi</h1><p>Tạo nhóm, dạng con và quy định cách trả lời. Template đề thi sẽ dùng các dạng đang hoạt động.</p></div><span className="subject-pill"><Tags size={15}/>{current ? `${current.code} · ${current.name}` : "Chưa chọn môn học"}</span></header>
      {error && <div className="api-error" role="alert">{error}</div>}{notice && <div className="question-formats-notice" role="status">{notice}</div>}
      {!current ? <section className="question-formats-empty">Chọn môn học ở menu bên trái để quản lý danh mục.</section> : <>
        <form className="question-format-create-group" onSubmit={(event) => void createGroup(event)}><div><span className="eyebrow">NHÓM MỚI</span><h2>Thêm nhóm dạng câu hỏi</h2></div><label>Tên nhóm<input name="label" required maxLength={120} placeholder="Ví dụ: Trắc nghiệm" /></label><label>Mã nhóm<input name="code" required maxLength={40} placeholder="Ví dụ: OBJECTIVE" /></label><button className="button-primary" type="submit" disabled={busy}><Plus size={16}/>Tạo nhóm</button></form>
        <div className="question-format-groups">{groups.map((group) => <section className="question-format-group-card" key={group.id}>
          <header><div><span className="eyebrow">{group.code}</span><h2>{group.label}</h2><p>{group.formats.filter((format) => format.isActive).length} dạng đang hoạt động</p></div>{group.isActive && <button className="icon-button" type="button" title="Ngừng nhóm và các dạng con" aria-label={`Ngừng nhóm ${group.label}`} onClick={() => void disable(`/api/v1/question-format-groups/${group.id}`, `nhóm ${group.label}`)} disabled={busy}><Power size={16}/></button>}</header>
          <div className="question-format-list">{group.formats.map((format) => <article className={`question-format-row ${format.isActive ? "" : "is-disabled"}`} key={format.id}><div className="question-format-title"><b>{format.label}</b><code>{format.code}</code></div><span className="response-mode-badge">{format.responseMode === "SPEAK_ALOUD" ? "Trả lời nói" : "Trả lời viết"}</span><span className="question-format-media">{format.requiresImage && <span><ImageIcon size={14}/> Ảnh</span>}{format.requiresAudio && <span><AudioLines size={14}/> Audio</span>}{!format.requiresImage && !format.requiresAudio && <small>Không yêu cầu media</small>}</span>{format.isActive ? <button className="text-button" type="button" onClick={() => void disable(`/api/v1/question-formats/${format.id}`, format.label)} disabled={busy}>Ngừng dùng</button> : <small>Đã ngừng</small>}</article>)}</div>
          {group.isActive && <form className="question-format-create-child" onSubmit={(event) => void createFormat(event, group)}><label>Tên dạng con<input name="label" required maxLength={150} placeholder="Ví dụ: Chọn một đáp án" /></label><label>Mã format<input name="code" required maxLength={64} placeholder="Ví dụ: MCQ_SINGLE" /></label><label>Format trả lời<select name="responseMode" defaultValue="WRITE"><option value="WRITE">Trả lời viết</option><option value="SPEAK_ALOUD">Trả lời nói</option></select></label><label className="question-format-check"><input name="requiresImage" type="checkbox"/>Bắt buộc ảnh</label><label className="question-format-check"><input name="requiresAudio" type="checkbox"/>Bắt buộc audio</label><button className="button-secondary" type="submit" disabled={busy}><Plus size={15}/>Thêm dạng con</button></form>}
        </section>)}{groups.length === 0 && <section className="question-formats-empty">Danh mục đang được khởi tạo hoặc chưa có nhóm nào.</section>}</div>
      </>}
    </div>}
  </WorkspacePageFrame>;
}
