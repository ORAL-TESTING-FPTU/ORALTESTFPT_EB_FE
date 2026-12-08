"use client";
import Portal from "@/components/exam/Portal";

import { Trash2, X } from "lucide-react";

type ConfirmDeleteDialogProps = {
  title: string;
  subject: string;
  detail?: string;
  description?: string;
  warning?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
};

export default function ConfirmDeleteDialog({ title, subject, detail, description = "Bạn có chắc muốn tiếp tục?", warning = "Thao tác này không thể hoàn tác.", confirmLabel = "Xóa", busy = false, onCancel, onConfirm }: ConfirmDeleteDialogProps) {
  return <Portal><div className="modal-backdrop delete-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
    <section className="question-modal delete-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-confirm-title" aria-describedby="delete-confirm-description">
      <div className="delete-confirm-heading"><span className="delete-confirm-icon"><Trash2 size={20} /></span><div><span className="modal-kicker">XÁC NHẬN XÓA</span><h2 id="delete-confirm-title">{title}</h2></div><button type="button" className="icon-button" onClick={onCancel} disabled={busy} aria-label="Đóng"><X size={18} /></button></div>
      <p className="delete-confirm-copy" id="delete-confirm-description">{description}</p>
      <div className="delete-confirm-summary"><span>{subject}</span>{detail && <small>{detail}</small>}</div>
      <div className="delete-confirm-warning"><b>{warning}</b></div>
      <div className="delete-confirm-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>Hủy</button><button type="button" className="delete-confirm-button" onClick={() => void onConfirm()} disabled={busy}>{busy ? "Đang xử lý..." : <><Trash2 size={15} /> {confirmLabel}</>}</button></div>
    </section>
  </div></Portal>;
}
