"use client";

import { useRef, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import styles from "./ClozeAuthoringEditor.module.css";

type Gap = { gapNo: number; correctAnswer: string; acceptedVariants: string; points: number; caseSensitive: boolean };
type Values = { prompt?: unknown; gaps?: unknown };
type Props = { value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void; afterPassage?: ReactNode };

function readGaps(value: unknown): Gap[] {
  return Array.isArray(value) ? value.map((raw, index) => {
    const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    return { gapNo: Number(row.gapNo) || index + 1, correctAnswer: String(row.correctAnswer ?? ""), acceptedVariants: Array.isArray(row.acceptedVariants) ? row.acceptedVariants.join("\n") : String(row.acceptedVariants ?? ""), points: Number(row.points) || 1, caseSensitive: Boolean(row.caseSensitive) };
  }) : [];
}

export default function ClozeAuthoringEditor({ value, onChange, afterPassage }: Props) {
  const passageRef = useRef<HTMLTextAreaElement>(null);
  const data = value as Values;
  const passage = String(data.prompt ?? "");
  const gaps = readGaps(data.gaps);
  const update = (nextPassage: string, nextGaps: Gap[]) => onChange({ ...value, prompt: nextPassage, gaps: nextGaps });

  function addGap() {
    const gapNo = Math.max(0, ...gaps.map((gap) => gap.gapNo)) + 1;
    const marker = `{{${gapNo}}}`;
    const field = passageRef.current;
    const start = field?.selectionStart ?? passage.length;
    const end = field?.selectionEnd ?? passage.length;
    const next = `${passage.slice(0, start)}${marker}${passage.slice(end)}`;
    update(next, [...gaps, { gapNo, correctAnswer: "", acceptedVariants: "", points: 1, caseSensitive: false }]);
    requestAnimationFrame(() => {
      if (!field) return;
      field.focus();
      field.setSelectionRange(start + marker.length, start + marker.length);
    });
  }

  function removeGap(gapNo: number) {
    const marker = new RegExp(`\\{\\{\\s*${gapNo}\\s*\\}\\}`, "g");
    update(passage.replace(marker, "_____"), gaps.filter((gap) => gap.gapNo !== gapNo));
  }

  const totalPoints = gaps.reduce((sum, gap) => sum + (Number.isFinite(gap.points) ? gap.points : 0), 0);
  const preview = passage.split(/(\{\{\s*\d+\s*\}\})/g).map((part, index) => {
    const match = part.match(/^\{\{\s*(\d+)\s*\}\}$/);
    return match ? <span className={styles.previewBlank} key={`${index}-${match[1]}`}>Ô {match[1]}</span> : <span key={index}>{part}</span>;
  });

  return <div className={styles.editor}>
    <section className={styles.passageSection}>
      <div className={styles.sectionHeading}><div><h4>Đoạn văn</h4><p>Đặt con trỏ tại vị trí cần điền rồi chèn chỗ trống.</p></div><button type="button" className="secondary-button" onClick={addGap}><Plus size={15} /> Chèn chỗ trống</button></div>
      <textarea ref={passageRef} value={passage} onChange={(event) => update(event.target.value, gaps)} rows={6} maxLength={12000} placeholder="Nhập đoạn văn, sau đó chèn các chỗ trống vào đúng vị trí…" aria-label="Đoạn văn có các chỗ trống" />
      <small>Dùng nút “Chèn chỗ trống” để thêm dấu điền vào đoạn văn. Mỗi dấu tương ứng một đáp án riêng.</small>
    </section>

    {afterPassage}
    <section className={styles.gapsSection}>
      <div className={styles.sectionHeading}><div><h4>Đáp án và điểm từng chỗ</h4><p>{gaps.length} chỗ trống · Tổng {totalPoints.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} điểm</p></div><button type="button" className="secondary-button" onClick={addGap} disabled={gaps.length >= 50}><Plus size={15} /> Thêm chỗ trống</button></div>
      {gaps.length ? <div className={styles.gapList}>{gaps.map((gap) => <article className={styles.gapRow} key={gap.gapNo}>
        <div className={styles.gapTitle}><span>Ô {gap.gapNo}</span><button type="button" className={styles.removeGap} onClick={() => removeGap(gap.gapNo)} aria-label={`Xóa chỗ trống ${gap.gapNo}`} title="Xóa chỗ trống"><Trash2 size={15} /></button></div>
        <label>Đáp án đúng<input value={gap.correctAnswer} maxLength={200} onChange={(event) => update(passage, gaps.map((item) => item.gapNo === gap.gapNo ? { ...item, correctAnswer: event.target.value } : item))} placeholder="Ví dụ: customs" /></label>
        <label>Đáp án tương đương<textarea value={gap.acceptedVariants} rows={2} onChange={(event) => update(passage, gaps.map((item) => item.gapNo === gap.gapNo ? { ...item, acceptedVariants: event.target.value } : item))} placeholder="Mỗi đáp án trên một dòng" /></label>
        <div className={styles.gapOptions}><label>Điểm<input type="number" min="0.01" max="100" step="0.01" value={gap.points} onChange={(event) => update(passage, gaps.map((item) => item.gapNo === gap.gapNo ? { ...item, points: Number(event.target.value) } : item))} /></label><label className={styles.caseSensitive}><input type="checkbox" checked={gap.caseSensitive} onChange={(event) => update(passage, gaps.map((item) => item.gapNo === gap.gapNo ? { ...item, caseSensitive: event.target.checked } : item))} /> Phân biệt hoa thường</label></div>
      </article>)}</div> : <div className={styles.empty}>Chèn ít nhất hai chỗ trống vào đoạn văn để nhập đáp án.</div>}
    </section>

    <section className={styles.previewSection}><h4>Xem trước</h4><p>{preview}</p><small>Đáp án từng ô được chấm riêng; điểm câu hỏi là tổng điểm các ô.</small></section>
  </div>;
}
