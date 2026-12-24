"use client";
import { useCallback, useEffect, useState } from "react";
import { Archive, Check, ChevronLeft, ChevronRight, Clock3, Copy, Image as ImageIcon, LoaderCircle, RotateCcw, Search, Upload, X } from "@/lib/icons";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import Portal from "@/components/exam/Portal";
import { ApiError, apiFetch } from "@/lib/api";
import { useSubjectWorkspace } from "@/lib/subject-workspace";
import styles from "./ImageLibrary.module.css";

type ImageAsset = { id: number; subjectId: number; url: string; fileName: string; contentType: string; byteSize: number; usageCount: number; archivedAt: string | null; createdAt: string };
const PAGE_SIZE = 12;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
const formatRelativeTime = (date: string) => {
  const elapsedSeconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  const relative = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  const unit = units.find(([, seconds]) => elapsedSeconds >= seconds);
  return unit ? relative.format(-Math.floor(elapsedSeconds / unit[1]), unit[0]) : "Vừa tải lên";
};

export default function ImageLibraryPage() {
  const { current } = useSubjectWorkspace();
  const [items, setItems] = useState<ImageAsset[]>([]);
  const [maxUploadMb, setMaxUploadMb] = useState(12);
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<ImageAsset | null>(null);

  const load = useCallback(async () => {
    if (!current) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ subjectId: String(current.id) });
      if (search.trim()) params.set("search", search.trim());
      if (includeArchived) params.set("includeArchived", "true");
      const response = await apiFetch<{ data: ImageAsset[]; maxUploadMb?: number }>("/api/v1/image-library?" + params);
      setItems(response.data);
      if (Number.isFinite(response.maxUploadMb) && response.maxUploadMb! > 0) setMaxUploadMb(Math.min(12, response.maxUploadMb!));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được thư viện ảnh.");
    } finally { setLoading(false); }
  }, [current, includeArchived, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 250);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setPreview(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pageItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const firstVisible = items.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastVisible = Math.min(page * PAGE_SIZE, items.length);

  async function uploadFiles(selectedFiles: FileList | File[]) {
    const files = Array.from(selectedFiles);
    if (!files.length || !current) return;
    setUploading(true); setError(""); setNotice("");
    let uploaded = 0;
    const failures: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        setUploadProgress({ current: index + 1, total: files.length, fileName: file.name });
        const invalid = !IMAGE_TYPES.has(file.type)
          ? "Chỉ hỗ trợ JPG, PNG hoặc WebP."
          : !file.size || file.size > maxUploadMb * 1024 * 1024
            ? `Ảnh phải lớn hơn 0 byte và không vượt quá ${maxUploadMb} MB.`
            : null;
        if (invalid) { failures.push(file.name + ": " + invalid); continue; }
        try {
          const params = new URLSearchParams({ subjectId: String(current.id), fileName: file.name });
          const response = await fetch("/api/v1/image-library?" + params, { method: "POST", headers: { "Content-Type": file.type }, body: file });
          if (!response.ok) {
            const payload = await response.json().catch(() => null) as { error?: string } | null;
            const detail = response.status === 413
              ? `Tệp ${formatSize(file.size)} vượt giới hạn tải lên ${maxUploadMb} MB. Hãy giảm dung lượng. Nếu tệp nhỏ hơn giới hạn này mà vẫn bị từ chối, quản trị viên cần kiểm tra giới hạn tại reverse proxy.`
              : payload?.error ?? `Máy chủ gặp lỗi khi tải ảnh (HTTP ${response.status}).`;
            throw new ApiError(detail, response.status);
          }
          uploaded += 1;
        } catch (cause) {
          failures.push(file.name + ": " + (cause instanceof Error ? cause.message : "Không tải được tệp."));
        }
      }
      await load();
      if (uploaded) setNotice("Đã tải lên " + uploaded + "/" + files.length + " ảnh.");
      if (failures.length) {
        const shown = failures.slice(0, 3).join("\n");
        setError(failures.length > 3 ? shown + "\n… và " + (failures.length - 3) + " tệp khác." : shown);
      }
    } finally { setUploading(false); setUploadProgress(null); }
  }

  async function setArchived(item: ImageAsset, restore: boolean) {
    setError(""); setNotice("");
    try {
      await apiFetch("/api/v1/image-library/" + item.id + "/" + (restore ? "restore" : "archive"), { method: "PATCH" });
      setNotice(restore ? "Đã khôi phục ảnh." : "Đã lưu trữ ảnh. Câu hỏi đang dùng ảnh này vẫn hiển thị bình thường.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không cập nhật được ảnh."); }
  }

  async function copyImageLink(item: ImageAsset) {
    try { await navigator.clipboard.writeText(item.url); setNotice("Đã sao chép liên kết ảnh."); setError(""); }
    catch { setError("Không thể sao chép liên kết trên trình duyệt này."); }
  }

  return (
    <WorkspacePageFrame active="images" title="Thư viện ảnh">
      {(account) => (
        <div className={"content-wrap audio-library-page " + styles.page}>
          <div className="page-heading"><div><span className="eyebrow"><span className="connection-dot" />{current?.code ?? "MÔN HỌC"} / MEDIA</span><h1>Thư viện ảnh</h1><p>Tải ảnh một lần, sau đó chọn lại trong câu hỏi thuộc môn học này.</p></div></div>
          {!current ? (
            <section className="question-panel empty-state">Chọn không gian môn học để mở thư viện ảnh.</section>
          ) : (
            <>
              <section className={"question-panel audio-library-upload " + styles.upload}>
                <div className="audio-library-upload-copy"><span className="audio-library-icon"><ImageIcon size={18} /></span><span><b>Thêm ảnh vào {current.code}</b><small>Chọn nhiều tệp cùng lúc · JPG, PNG hoặc WebP · Tối đa {maxUploadMb} MB/tệp</small></span></div>
                <div className="audio-library-upload-actions">
                  <label className={"primary-button audio-library-upload-button " + styles.uploadButton + (uploading ? " is-disabled" : "")}>
                    <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { if (event.currentTarget.files) void uploadFiles(event.currentTarget.files); event.currentTarget.value = ""; }} />
                    {uploading ? <LoaderCircle size={15} className="spin" /> : <Upload size={15} />}{uploading ? "Đang tải ảnh…" : "Chọn ảnh"}
                  </label>
                </div>
              </section>
              {uploadProgress && <div className="audio-library-progress" role="status"><span>Đang tải {uploadProgress.current}/{uploadProgress.total}</span><b title={uploadProgress.fileName}>{uploadProgress.fileName}</b><span className="audio-library-progress-track"><i style={{ width: Math.round(uploadProgress.current / uploadProgress.total * 100) + "%" }} /></span></div>}
              {notice && <div className="audio-library-notice" role="status">{notice}</div>}
              {error && <div className="api-error audio-library-error" role="alert">{error}</div>}
              <section className={"question-panel audio-library-panel image-library-panel " + styles.panel}>
                <div className={"panel-heading audio-library-heading " + styles.heading}>
                  <div className="audio-library-heading-copy"><div className="panel-title-line"><ImageIcon size={20} /><h2>Ảnh của môn học</h2><span className="count-pill">{items.length} ảnh</span></div><p>Các ảnh đã tải lên cho môn học này.</p></div>
                  <div className="audio-library-toolbar"><label className="table-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm theo tên ảnh…" /></label></div>
                  {account.role !== "LECTURER" && <button type="button" className={"audio-library-archived-toggle" + (includeArchived ? " is-active" : "")} aria-pressed={includeArchived} onClick={() => { setPage(1); setIncludeArchived((value) => !value); }}><Archive size={13} />{includeArchived ? "Đang hiện ảnh lưu trữ" : "Hiện ảnh lưu trữ"}</button>}
                </div>
                {loading ? (
                  <div className="empty-state"><LoaderCircle size={16} className="spin" /> Đang tải thư viện…</div>
                ) : pageItems.length ? (
                  <>
                    <div className={styles.grid}>
                      {pageItems.map((item) => (
                        <article className={styles.card + (item.archivedAt ? " " + styles.archived : "")} key={item.id}>
                          <button type="button" className={styles.thumbnailButton} onClick={() => setPreview(item)} aria-label={"Xem ảnh " + item.fileName}><img className={styles.thumbnail} src={item.url} alt={item.fileName} loading="lazy" /></button>
                          <div className={styles.cardBody}>
                            <div className={styles.cardTitleLine}><b className={styles.fileName} title={item.fileName}>{item.fileName}</b>{item.archivedAt ? <span className="audio-library-state-pill"><Check size={12} />Đã lưu trữ</span> : <span className={"audio-library-live-state " + styles.ready}>Sẵn sàng</span>}</div>
                            <div className={styles.metadata}><span><Clock3 size={13} />{formatRelativeTime(item.createdAt)}</span><span>{formatSize(item.byteSize)}</span><span>{item.usageCount} câu hỏi</span></div>
                            <div className={styles.actions}>
                              <button type="button" className={"secondary-button " + styles.actionButton} onClick={() => setPreview(item)}>Xem ảnh</button>
                              {account.role !== "LECTURER" && <button type="button" className={"icon-button audio-library-action " + styles.archiveButton} title={item.archivedAt ? "Khôi phục ảnh" : "Lưu trữ ảnh"} aria-label={(item.archivedAt ? "Khôi phục " : "Lưu trữ ") + item.fileName} onClick={() => void setArchived(item, Boolean(item.archivedAt))}>{item.archivedAt ? <RotateCcw size={16} /> : <Archive size={16} />}</button>}
                              <button type="button" className={"icon-button audio-library-action " + styles.copyButton} title="Sao chép liên kết" aria-label={"Sao chép liên kết " + item.fileName} onClick={() => void copyImageLink(item)}><Copy size={15} /></button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className={"table-footer audio-library-table-footer " + styles.footer}>
                      <span>Hiển thị <b>{firstVisible}–{lastVisible}</b> trên <b>{items.length}</b> ảnh</span>
                      <div className="pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước"><ChevronLeft size={14} /></button><button type="button" className="page-current" aria-current="page" aria-label={"Trang " + page + " trên " + pageCount}>{page}</button><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} aria-label="Trang sau"><ChevronRight size={14} /></button><span>{page}/{pageCount}</span></div>
                    </div>
                  </>
                ) : <div className={"empty-state " + styles.empty}>{search ? "Không có ảnh khớp tìm kiếm." : "Thư viện môn học chưa có ảnh. Chọn tệp lên để dùng lại trong câu hỏi."}</div>}
              </section>
            </>
          )}
          {preview && <Portal><div className={styles.lightbox} role="presentation" onClick={() => setPreview(null)}><div className={styles.lightboxDialog} role="dialog" aria-modal="true" aria-label={"Xem ảnh " + preview.fileName} onClick={(event) => event.stopPropagation()}><div className={styles.lightboxHeader}><span title={preview.fileName}>{preview.fileName}</span><button type="button" className={styles.closeButton} onClick={() => setPreview(null)} aria-label="Đóng ảnh"><X size={20} /></button></div><img src={preview.url} alt={preview.fileName} /></div></div></Portal>}
        </div>
      )}
    </WorkspacePageFrame>
  );
}
