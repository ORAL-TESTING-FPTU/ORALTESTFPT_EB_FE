"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Boxes, BookOpen, FileQuestion, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import { ApiError, apiFetch } from "@/lib/api";

type Topic = { id: number; code: string; name: string; description: string | null; isActive: boolean; createdAt: string; updatedAt: string; _count?: { units: number } };
type Unit = { id: number; unitNo: number; unitName: string; topicId: number | null; topic: Pick<Topic, "id" | "code" | "name"> | null; _count?: { parts: number; items: number } };
type Tab = "topics" | "units";

function getError(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API.";
}

export default function TopicsPage() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [tab, setTab] = useState<Tab>("topics");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingUnit, setDeletingUnit] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [topicDialog, setTopicDialog] = useState<Topic | "new" | null>(null);
  const [unitDialog, setUnitDialog] = useState<Unit | "new" | null>(null);
  const [unitToDelete, setUnitToDelete] = useState<Unit | null>(null);
  const [unitTopicId, setUnitTopicId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextTopics, nextUnits] = await Promise.all([
        apiFetch<Topic[]>("/api/v1/topics"),
        apiFetch<Unit[]>("/api/v1/units"),
      ]);
      setTopics(nextTopics);
      setUnits(nextUnits);
    } catch (cause) { setError(getError(cause)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void loadData(); }, 0); return () => window.clearTimeout(timer); }, [loadData]);

  const filteredTopics = useMemo(() => topics.filter((topic) => `${topic.code} ${topic.name} ${topic.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())), [topics, search]);
  const filteredUnits = useMemo(() => units.filter((unit) => `${unit.unitNo} ${unit.unitName} ${unit.topic?.name ?? "Chưa gán chủ đề"}`.toLowerCase().includes(search.trim().toLowerCase())), [units, search]);

  function openUnit(unit: Unit | "new") {
    setUnitDialog(unit);
    setUnitTopicId(unit === "new" ? "" : unit.topicId ? String(unit.topicId) : "");
  }

  async function saveTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body = { code: String(values.get("code")).trim(), name: String(values.get("name")).trim(), description: String(values.get("description")).trim() || null, isActive: values.get("isActive") === "on" };
    setSaving(true); setError("");
    try {
      if (topicDialog === "new") await apiFetch<Topic>("/api/v1/topics", { method: "POST", body: JSON.stringify(body) });
      else if (topicDialog) await apiFetch<Topic>(`/api/v1/topics/${topicDialog.id}`, { method: "PATCH", body: JSON.stringify(body) });
      setTopicDialog(null); setNotice(topicDialog === "new" ? "Đã tạo chủ đề." : "Đã cập nhật chủ đề."); await loadData();
    } catch (cause) { setError(getError(cause)); }
    finally { setSaving(false); }
  }

  async function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body = { unitNo: Number(values.get("unitNo")), unitName: String(values.get("unitName")).trim(), topicId: unitTopicId ? Number(unitTopicId) : null };
    setSaving(true); setError("");
    try {
      if (unitDialog === "new") await apiFetch<Unit>("/api/v1/units", { method: "POST", body: JSON.stringify(body) });
      else if (unitDialog) await apiFetch<Unit>(`/api/v1/units/${unitDialog.id}`, { method: "PATCH", body: JSON.stringify(body) });
      setUnitDialog(null); setNotice(unitDialog === "new" ? "Đã tạo Unit." : "Đã cập nhật Unit."); await loadData();
    } catch (cause) { setError(getError(cause)); }
    finally { setSaving(false); }
  }

  async function toggleTopic(topic: Topic) {
    setError("");
    try { await apiFetch<Topic>(`/api/v1/topics/${topic.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !topic.isActive }) }); await loadData(); }
    catch (cause) { setError(getError(cause)); }
  }

  async function removeTopic(topic: Topic) {
    if (!window.confirm(`Xóa chủ đề ${topic.code} · ${topic.name}? Unit đang thuộc chủ đề sẽ được chuyển thành chưa gán.`)) return;
    setError("");
    try { await apiFetch<void>(`/api/v1/topics/${topic.id}`, { method: "DELETE" }); setNotice("Đã xóa chủ đề."); await loadData(); }
    catch (cause) { setError(getError(cause)); }
  }

  async function removeUnit() {
    if (!unitToDelete) return;
    setDeletingUnit(true);
    setError("");
    try { await apiFetch<void>(`/api/v1/units/${unitToDelete.id}`, { method: "DELETE" }); setUnitToDelete(null); setNotice("Đã xóa Unit."); await loadData(); }
    catch (cause) { setError(getError(cause)); }
    finally { setDeletingUnit(false); }
  }

  const topicOptions = [{ value: "", label: "Chưa gán chủ đề" }, ...topics.map((topic) => ({ value: String(topic.id), label: `${topic.code} · ${topic.name}` }))];

  return <WorkspacePageFrame active="topics" title="Chủ đề & Unit">{() => <div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />PEN401 <span className="eyebrow-separator">/</span> DANH MỤC HỌC TẬP</div><h1>Chủ đề & Unit</h1><p>Quản lý nhóm chủ đề và các Unit đang được dùng trong đề thi, câu hỏi.</p></div><div className="heading-actions"><button className="secondary-button" onClick={() => tab === "topics" ? setTopicDialog("new") : openUnit("new")}><Plus size={15} />{tab === "topics" ? "Tạo chủ đề" : "Tạo Unit"}</button></div></div>
    {error && <div className="api-error" role="alert">{error}</div>}{notice && <div className="management-notice"><Boxes size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}
    <section className="stats-grid"><article className="stat-card"><div className="stat-top"><span>Tổng chủ đề</span><span className="stat-icon violet"><Boxes size={17} /></span></div><div className="stat-value">{topics.length}<span className="stat-unit">chủ đề</span></div><div className="stat-foot">{topics.filter((topic) => topic.isActive).length} đang hoạt động</div></article><article className="stat-card"><div className="stat-top"><span>Tổng Unit</span><span className="stat-icon blue"><BookOpen size={17} /></span></div><div className="stat-value">{units.length}<span className="stat-unit">Unit</span></div><div className="stat-foot">{units.filter((unit) => unit.topicId === null).length} chưa gán chủ đề</div></article><article className="stat-card"><div className="stat-top"><span>Câu hỏi liên quan</span><span className="stat-icon mint"><FileQuestion size={17} /></span></div><div className="stat-value">{units.reduce((total, unit) => total + (unit._count?.items ?? 0), 0)}<span className="stat-unit">câu</span></div><div className="stat-foot">Tổng theo Unit hiện có</div></article><article className="stat-card"><div className="stat-top"><span>Đang hoạt động</span><span className="stat-icon amber"><Boxes size={17} /></span></div><div className="stat-value">{topics.filter((topic) => topic.isActive).length}<span className="stat-unit">chủ đề</span></div><div className="stat-foot">Có thể gán cho Unit</div></article></section>
    <section className="question-panel management-panel topics-panel"><div className="panel-heading"><div><div className="panel-title-line"><h2>Danh mục học tập</h2><span className="count-pill">{tab === "topics" ? filteredTopics.length : filteredUnits.length}</span></div><p>Dữ liệu được đọc và cập nhật trực tiếp qua API backend.</p></div><label className="table-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === "topics" ? "Tìm mã, tên chủ đề..." : "Tìm Unit, chủ đề..."} /></label></div>
      <div className="section-tabs"><button className={tab === "topics" ? "tab-active" : ""} onClick={() => setTab("topics")}>Chủ đề <span className="count-pill">{topics.length}</span></button><button className={tab === "units" ? "tab-active" : ""} onClick={() => setTab("units")}>Unit <span className="count-pill">{units.length}</span></button></div>
      {tab === "topics" ? <div className="table-scroll"><table className="mobile-card-table management-table topic-table"><thead><tr><th>MÃ CHỦ ĐỀ</th><th>TÊN CHỦ ĐỀ</th><th>MÔ TẢ</th><th>UNIT</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody>{filteredTopics.map((topic) => <tr key={topic.id}><td><span className="exam-code">{topic.code}</span></td><td><b>{topic.name}</b></td><td className="management-muted">{topic.description || "—"}</td><td>{topic._count?.units ?? units.filter((unit) => unit.topicId === topic.id).length}</td><td><span className={`status-pill ${topic.isActive ? "status-active" : "status-inactive"}`}>{topic.isActive ? "Đang hoạt động" : "Đã tắt"}</span></td><td><div className="management-actions"><button title="Chỉnh sửa" aria-label={`Sửa ${topic.code}`} onClick={() => setTopicDialog(topic)}><Pencil size={14} /></button><button title={topic.isActive ? "Tắt chủ đề" : "Bật chủ đề"} onClick={() => void toggleTopic(topic)}>{topic.isActive ? "Tắt" : "Bật"}</button><button title="Xóa" aria-label={`Xóa ${topic.code}`} onClick={() => void removeTopic(topic)}><Trash2 size={14} /></button></div></td></tr>)}{!loading && filteredTopics.length === 0 && <tr><td colSpan={6}><div className="empty-state">{search ? "Không tìm thấy chủ đề phù hợp." : "Chưa có chủ đề."}</div></td></tr>}{loading && <tr><td colSpan={6}><div className="empty-state">Đang tải danh mục...</div></td></tr>}</tbody></table></div> : <div className="table-scroll"><table className="mobile-card-table management-table unit-table"><thead><tr><th>UNIT</th><th>TÊN UNIT</th><th>CHỦ ĐỀ</th><th>ĐỀ THI</th><th>CÂU HỎI</th><th>THAO TÁC</th></tr></thead><tbody>{filteredUnits.map((unit) => <tr key={unit.id}><td><span className="unit-chip">U{unit.unitNo}</span></td><td><b>{unit.unitName}</b></td><td>{unit.topic ? <span className="exam-code">{unit.topic.code} · {unit.topic.name}</span> : <span className="management-muted">Chưa gán</span>}</td><td>{unit._count?.parts ?? 0}</td><td>{unit._count?.items ?? 0}</td><td><div className="management-actions"><button title="Chỉnh sửa" aria-label={`Sửa Unit ${unit.unitNo}`} onClick={() => openUnit(unit)}><Pencil size={14} /></button><button title="Xóa" aria-label={`Xóa Unit ${unit.unitNo}`} onClick={() => setUnitToDelete(unit)}><Trash2 size={14} /></button></div></td></tr>)}{!loading && filteredUnits.length === 0 && <tr><td colSpan={6}><div className="empty-state">{search ? "Không tìm thấy Unit phù hợp." : "Chưa có Unit."}</div></td></tr>}{loading && <tr><td colSpan={6}><div className="empty-state">Đang tải Unit...</div></td></tr>}</tbody></table></div>}
    </section>
    {topicDialog && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setTopicDialog(null); }}><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="topic-dialog-title"><div className="modal-header"><div><span className="modal-kicker">TOPIC</span><h2 id="topic-dialog-title">{topicDialog === "new" ? "Tạo chủ đề" : "Chỉnh sửa chủ đề"}</h2><p>Lưu trực tiếp vào danh mục backend.</p></div><button className="icon-button" onClick={() => setTopicDialog(null)} aria-label="Đóng"><X size={17} /></button></div><form onSubmit={(event) => void saveTopic(event)}><div className="form-grid"><label>Mã chủ đề<input name="code" required maxLength={50} defaultValue={topicDialog === "new" ? "" : topicDialog.code} placeholder="Ví dụ: READING" /></label><label>Tên chủ đề<input name="name" required maxLength={150} defaultValue={topicDialog === "new" ? "" : topicDialog.name} placeholder="Tên chủ đề" /></label><label className="form-full">Mô tả<textarea name="description" defaultValue={topicDialog === "new" ? "" : topicDialog.description ?? ""} placeholder="Mô tả ngắn" /></label><label className="management-checkbox form-full"><input name="isActive" type="checkbox" defaultChecked={topicDialog === "new" || topicDialog.isActive} /> Đang hoạt động</label></div><div className="modal-footer"><button className="secondary-button" type="button" onClick={() => setTopicDialog(null)}>Hủy</button><button className="primary-button" disabled={saving}>{saving ? "Đang lưu..." : "Lưu chủ đề"}</button></div></form></section></div>}
    {unitDialog && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setUnitDialog(null); }}><section className="question-modal management-modal" role="dialog" aria-modal="true" aria-labelledby="unit-dialog-title"><div className="modal-header"><div><span className="modal-kicker">UNIT</span><h2 id="unit-dialog-title">{unitDialog === "new" ? "Tạo Unit" : "Chỉnh sửa Unit"}</h2><p>Mỗi Unit có mã số duy nhất trên toàn hệ thống.</p></div><button className="icon-button" onClick={() => setUnitDialog(null)} aria-label="Đóng"><X size={17} /></button></div><form onSubmit={(event) => void saveUnit(event)}><div className="form-grid"><label>Số Unit<input name="unitNo" type="number" min="1" required defaultValue={unitDialog === "new" ? "" : unitDialog.unitNo} /></label><label>Tên Unit<input name="unitName" required defaultValue={unitDialog === "new" ? "" : unitDialog.unitName} placeholder="Ví dụ: Unit 1" /></label><label className="form-full">Chủ đề<DropdownSelect value={unitTopicId} options={topicOptions} onChange={setUnitTopicId} ariaLabel="Chủ đề của Unit" className="dropdown-field" /></label></div><div className="modal-footer"><button className="secondary-button" type="button" onClick={() => setUnitDialog(null)}>Hủy</button><button className="primary-button" disabled={saving}>{saving ? "Đang lưu..." : "Lưu Unit"}</button></div></form></section></div>}
    {unitToDelete && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingUnit) setUnitToDelete(null); }}><section className="question-modal management-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-unit-title" aria-describedby="delete-unit-description" onKeyDown={(event) => { if (event.key === "Escape" && !deletingUnit) setUnitToDelete(null); }}><div className="modal-header"><div><span className="modal-kicker">XÁC NHẬN</span><h2 id="delete-unit-title">Xóa Unit này?</h2><p id="delete-unit-description">Bạn sắp xóa Unit {unitToDelete.unitNo} · {unitToDelete.unitName}.</p></div><button className="icon-button" type="button" onClick={() => setUnitToDelete(null)} aria-label="Đóng" disabled={deletingUnit}><X size={17} /></button></div><div className="modal-footer"><button className="secondary-button" type="button" onClick={() => setUnitToDelete(null)} disabled={deletingUnit} autoFocus>Hủy</button><button className="primary-button" type="button" onClick={() => void removeUnit()} disabled={deletingUnit}><Trash2 size={14} />{deletingUnit ? "Đang xóa..." : "Xóa Unit"}</button></div></section></div>}
  </div>}</WorkspacePageFrame>;
}
