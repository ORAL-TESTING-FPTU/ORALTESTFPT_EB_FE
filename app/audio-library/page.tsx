"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowDownUp, AudioLines, Check, ChevronLeft, ChevronRight, Clock3, Copy, FileAudio, Filter, LoaderCircle, MoreHorizontal, Music2, RotateCcw, Search, Upload } from "@/lib/icons";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect from "@/components/DropdownSelect";
import { ApiError, apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AudioAsset = { id: number; subjectId: number; url: string; fileName: string; contentType: string; byteSize: number; usageCount: number; archivedAt: string | null; createdAt: string };
const MAX_BYTES = 30 * 1024 * 1024;
function explainUploadFailure(status: number, serverMessage?: string, fileSize?: number, maxBytes = MAX_BYTES) {
  const message = serverMessage?.trim();
  if (status === 413) return `Tệp ${fileSize ? formatSize(fileSize) : "đã chọn"} vượt giới hạn tải lên ${formatSize(maxBytes)}. Hãy giảm dung lượng tệp. Nếu tệp nhỏ hơn giới hạn này mà vẫn bị từ chối, quản trị viên cần kiểm tra giới hạn tại reverse proxy.`;
  if (status === 503 && /store audio in the media library/i.test(message ?? "")) return "API không lưu được audio vào thư viện. Kiểm tra kết nối kho lưu trữ MinIO và nhật ký API.";
  if (status === 503) return message || "Dịch vụ tải audio đang tạm thời không khả dụng. Kiểm tra API và kho lưu trữ rồi thử lại.";
  if (status >= 500) return message || `Máy chủ gặp lỗi khi tải audio (HTTP ${status}). Hãy kiểm tra nhật ký API để biết nguyên nhân.`;
  return message || `Tải audio thất bại (HTTP ${status}).`;
}
const PAGE_SIZE = 10;
const TYPES = new Set(["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "audio/mp4"]);
const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const formatLabel = (contentType: string) => ({ "audio/mpeg": "MP3", "audio/wav": "WAV", "audio/ogg": "OGG", "audio/webm": "WebM", "audio/mp4": "MP4" }[contentType] ?? contentType.split("/").pop()?.toUpperCase() ?? "Audio");
const formatRelativeTime = (date: string) => {
  const elapsedSeconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  const relative = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31_536_000], ["month", 2_592_000], ["week", 604_800], ["day", 86_400], ["hour", 3_600], ["minute", 60]];
  const unit = units.find(([, seconds]) => elapsedSeconds >= seconds);
  return unit ? relative.format(-Math.floor(elapsedSeconds / unit[1]), unit[0]) : "Vừa tải lên";
};

export default function AudioLibraryPage() {
  const { current } = useSubjectWorkspace();
  const [items, setItems] = useState<AudioAsset[]>([]);
  const [maxUploadMb, setMaxUploadMb] = useState(30);
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [formatFilter, setFormatFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "name">("newest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!current) return;
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ subjectId: String(current.id) });
      if (search.trim()) params.set("search", search.trim());
      if (includeArchived) params.set("includeArchived", "true");
      const result = await apiFetch<{ data: AudioAsset[]; maxUploadMb?: number }>(`/api/v1/audio-library?${params}`);
      setItems(result.data);
      if (Number.isFinite(result.maxUploadMb) && result.maxUploadMb! > 0) setMaxUploadMb(Math.min(30, result.maxUploadMb!));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được thư viện audio."); }
    finally { setLoading(false); }
  }, [current, includeArchived, search]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 250); return () => window.clearTimeout(timer); }, [load]);
  const changeSearch = (value: string) => { setSearch(value); setPage(1); };
  const changeFormatFilter = (value: string) => { setFormatFilter(value); setPage(1); };
  const changeSortOrder = (value: typeof sortOrder) => { setSortOrder(value); setPage(1); };
  const toggleArchived = () => { setIncludeArchived((value) => !value); setPage(1); };
  const visibleItems = items
    .filter((item) => formatFilter === "all" || formatLabel(item.contentType) === formatFilter)
    .sort((first, second) => sortOrder === "name"
      ? first.fileName.localeCompare(second.fileName, "vi")
      : sortOrder === "oldest"
        ? first.createdAt.localeCompare(second.createdAt)
        : second.createdAt.localeCompare(first.createdAt));
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE));
  const pageItems = visibleItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const firstVisible = visibleItems.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastVisible = Math.min(page * PAGE_SIZE, visibleItems.length);
  async function uploadFiles(selectedFiles: FileList | File[]) {
    const files = Array.from(selectedFiles);
    if (!files.length || !current) return;
    setUploading(true); setError(""); setNotice("");
    let uploaded = 0;
    const failures: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        setUploadProgress({ current: index + 1, total: files.length, fileName: file.name });
        const validationError = !TYPES.has(file.type)
          ? "Định dạng không được hỗ trợ"
          : !file.size || file.size > maxUploadMb * 1024 * 1024
            ? `Tệp phải lớn hơn 0 byte và không vượt quá ${maxUploadMb} MB`
            : null;
        if (validationError) { failures.push(`${file.name}: ${validationError}`); continue; }
        try {
          const params = new URLSearchParams({ subjectId: String(current.id), fileName: file.name });
          const response = await fetch(`/api/v1/audio-library?${params}`, { method: "POST", headers: { "Content-Type": file.type }, body: file });
          if (!response.ok) {
            const payload = await response.json().catch(() => null) as { error?: string } | null;
            throw new ApiError(explainUploadFailure(response.status, payload?.error, file.size, maxUploadMb * 1024 * 1024), response.status);
          }
          uploaded += 1;
        } catch (cause) {
          failures.push(`${file.name}: ${cause instanceof Error ? cause.message : "Không tải được tệp"}`);
        }
      }
      await load();
      if (uploaded) setNotice(`Đã tải lên ${uploaded}/${files.length} tệp audio.`);
      if (failures.length) {
        const visibleFailures = failures.slice(0, 3).join("\n");
        setError(failures.length > 3 ? `${visibleFailures}\n… và ${failures.length - 3} tệp khác.` : visibleFailures);
      }
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }
  async function setArchived(item: AudioAsset, restore: boolean) {
    setError(""); setNotice("");
    try { await apiFetch(`/api/v1/audio-library/${item.id}/${restore ? "restore" : "archive"}`, { method: "PATCH" }); setNotice(restore ? "Đã khôi phục audio." : "Đã lưu trữ audio. Các câu hỏi đang dùng audio này vẫn phát bình thường."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không cập nhật được audio."); }
  }
  async function copyAudioLink(item: AudioAsset) {
    try { await navigator.clipboard.writeText(item.url); setNotice("Đã sao chép liên kết audio."); setError(""); }
    catch { setError("Không thể sao chép liên kết trên trình duyệt này."); }
  }
  return (
    <WorkspacePageFrame active="audio" title="Thư viện audio">
      {(account) => (
        <div className="content-wrap audio-library-page">
          <div className="page-heading"><div><span className="eyebrow"><span className="connection-dot" />{current?.code ?? "MÔN HỌC"} / MEDIA</span><h1>Thư viện audio</h1><p>Tải audio một lần, sau đó chọn lại trong câu hỏi thuộc môn học này.</p></div></div>
          {!current ? (
            <section className="question-panel empty-state">Chọn không gian môn học để mở thư viện audio.</section>
          ) : (
            <>
              <section className="question-panel audio-library-upload">
                <div className="audio-library-upload-copy"><span className="audio-library-icon"><Music2 size={18} /></span><span><b>Thêm audio vào {current.code}</b><small>Chọn nhiều tệp cùng lúc · MP3, WAV, OGG, WebM hoặc MP4 · Tối đa {maxUploadMb} MB/tệp</small></span></div>
                <div className="audio-library-upload-actions">
                  <label className={`primary-button audio-library-upload-button${uploading ? " is-disabled" : ""}`}><input type="file" multiple accept="audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4" disabled={uploading} onChange={(event) => { if (event.currentTarget.files) void uploadFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />{uploading ? <LoaderCircle size={15} className="spin" /> : <Upload size={15} />}{uploading ? "Đang tải tệp…" : "Chọn audio"}</label>
                </div>
              </section>
              {uploadProgress && <div className="audio-library-progress" role="status"><span>Đang tải {uploadProgress.current}/{uploadProgress.total}</span><b title={uploadProgress.fileName}>{uploadProgress.fileName}</b><Progress aria-label={`Đang tải ${uploadProgress.fileName}`} value={Math.round(uploadProgress.current / uploadProgress.total * 100)} className="audio-library-progress-track" /></div>}
              {notice && <div className="audio-library-notice" role="status">{notice}</div>}
              {error && <div className="api-error audio-library-error" role="alert">{error}</div>}
              <section className="question-panel audio-library-panel">
                <div className="panel-heading audio-library-heading">
                  <div className="audio-library-heading-copy">
                    <div className="panel-title-line"><AudioLines size={20} /><h2>Audio của môn học</h2><span className="count-pill">{visibleItems.length} tệp</span></div>
                    <p>Các file audio đã được tải lên cho môn học này.</p>
                  </div>
                  <div className="audio-library-toolbar">
                    <label className="table-search"><Search size={16} /><input value={search} onChange={(event) => changeSearch(event.target.value)} placeholder="Tìm kiếm audio…" /></label>
                    <label className="audio-library-select"><Filter size={15} /><DropdownSelect ariaLabel="Lọc theo định dạng" value={formatFilter} onChange={changeFormatFilter} className="audio-library-dropdown" options={[{ value: "all", label: "Tất cả định dạng" }, { value: "MP3", label: "MP3" }, { value: "WAV", label: "WAV" }, { value: "OGG", label: "OGG" }, { value: "WebM", label: "WebM" }, { value: "MP4", label: "MP4" }]} /></label>
                    <label className="audio-library-select audio-library-sort"><ArrowDownUp size={15} /><DropdownSelect ariaLabel="Sắp xếp audio" value={sortOrder} onChange={(value) => changeSortOrder(value as typeof sortOrder)} className="audio-library-dropdown" options={[{ value: "newest", label: "Mới nhất" }, { value: "oldest", label: "Cũ nhất" }, { value: "name", label: "Tên A–Z" }]} /></label>
                  </div>
                  {account.role !== "LECTURER" && <button type="button" className={`audio-library-archived-toggle${includeArchived ? " is-active" : ""}`} aria-pressed={includeArchived} onClick={toggleArchived}><Archive size={13} />{includeArchived ? "Đang hiện tệp lưu trữ" : "Hiện tệp lưu trữ"}</button>}
                </div>
                {loading ? (
                  <div className="empty-state"><LoaderCircle size={16} className="spin" /> Đang tải thư viện…</div>
                ) : visibleItems.length ? (
                  <>
                  <div className="audio-library-table-wrap">
                    <Table className="audio-library-table">
                      <TableHeader><TableRow><TableHead scope="col">Tệp audio</TableHead><TableHead scope="col">Ngày tải</TableHead><TableHead scope="col">Dung lượng</TableHead><TableHead scope="col">Định dạng</TableHead><TableHead scope="col">Lượt dùng</TableHead><TableHead scope="col">Nghe thử</TableHead><TableHead scope="col">Trạng thái</TableHead><TableHead scope="col"><span className="sr-only">Thao tác</span></TableHead></TableRow></TableHeader>
                      <TableBody>{pageItems.map((item) => (
                        <TableRow className={item.archivedAt ? "is-archived" : ""} key={item.id}>
                          <TableCell><div className="audio-library-table-file"><span className="audio-library-row-icon"><AudioLines size={19} /></span><b className="audio-library-row-name" title={item.fileName}>{item.fileName}</b></div></TableCell>
                          <TableCell className="audio-library-table-muted"><Clock3 size={13} />{formatRelativeTime(item.createdAt)}</TableCell>
                          <TableCell className="audio-library-table-muted"><FileAudio size={13} />{formatSize(item.byteSize)}</TableCell>
                          <TableCell><span className="audio-library-format-pill">{formatLabel(item.contentType)}</span></TableCell>
                          <TableCell>{item.usageCount} câu hỏi</TableCell>
                          <TableCell><audio controls preload="none" src={item.url || undefined} aria-label={`Nghe thử ${item.fileName}`} /></TableCell>
                          <TableCell>{item.archivedAt ? <span className="audio-library-state-pill"><Check size={12} />Đã lưu trữ</span> : <span className="audio-library-live-state">Sẵn sàng</span>}</TableCell>
                          <TableCell><div className="audio-library-row-actions">
                            {account.role !== "LECTURER" && <button type="button" className="icon-button audio-library-action" title={item.archivedAt ? "Khôi phục" : "Lưu trữ"} aria-label={`${item.archivedAt ? "Khôi phục" : "Lưu trữ"} ${item.fileName}`} onClick={() => void setArchived(item, Boolean(item.archivedAt))}>{item.archivedAt ? <RotateCcw size={16} /> : <Archive size={16} />}</button>}
                            <details className="audio-library-more"><summary aria-label={`Thao tác khác với ${item.fileName}`} title="Thao tác khác"><MoreHorizontal size={17} /></summary><div><button type="button" onClick={(event) => { void copyAudioLink(item); event.currentTarget.closest("details")?.removeAttribute("open"); }}><Copy size={14} />Sao chép liên kết</button></div></details>
                          </div></TableCell>
                        </TableRow>
                      ))}</TableBody>
                    </Table>
                  </div>
                  {visibleItems.length > 0 && <div className="table-footer audio-library-table-footer"><span>Hiển thị <b>{firstVisible}–{lastVisible}</b> trên <b>{visibleItems.length}</b> audio</span><div className="pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={14} /></button><button type="button" className="page-current" aria-current="page" aria-label={`Trang ${page} trên ${pageCount}`}>{page}</button><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} aria-label="Trang sau"><ChevronRight size={14} /></button><span>{page}/{pageCount}</span></div></div>}
                  </>
                ) : (
                  <div className="empty-state">{search || formatFilter !== "all" ? "Không có audio khớp bộ lọc." : "Thư viện môn học chưa có audio. Chọn tệp lên để dùng lại trong câu hỏi."}</div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </WorkspacePageFrame>
  );
}
