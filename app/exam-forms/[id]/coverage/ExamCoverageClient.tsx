"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Target } from "lucide-react";
import { apiFetch } from "@/lib/api";

type Coverage = {
  examFormId: number;
  courseCode: string;
  itemCount: number;
  coveredOutcomeCount: number;
  data: Array<{ code: string; name: string; itemCount: number; explicitlyMappedCount: number; unitInheritedCount: number; items: Array<{ partNo: number; sectionCode: string; itemNo: number; explicit: boolean; inherited: boolean }> }>;
};

export default function ExamCoverageClient({ formId }: { formId: number }) {
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let active = true; void apiFetch<Coverage>(`/api/v1/exam-forms/${formId}/coverage`).then((data) => { if (active) setCoverage(data); }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được báo cáo CLO."); }); return () => { active = false; }; }, [formId]);

  return <main className="page-shell"><header className="page-heading"><div><Link href={`/exam-forms/${formId}/configure`} className="secondary-button"><ArrowLeft size={15} />Về cấu hình đề</Link><span className="page-kicker"><Target size={14} />ĐỘ PHỦ ĐẦU RA</span><h1>Báo cáo CLO</h1><p>Độ phủ được tổng hợp từ CLO gắn trực tiếp vào câu hỏi và CLO kế thừa từ Unit.</p></div></header>
    {error && <div role="alert" className="alert alert-error">{error}</div>}
    {coverage && <><section style={{ display: "flex", gap: 12, margin: "20px 0" }}><article className="card"><span>Tổng câu hỏi</span><strong style={{ display: "block", fontSize: 24 }}>{coverage.itemCount}</strong></article><article className="card"><span>CLO có câu hỏi</span><strong style={{ display: "block", fontSize: 24 }}>{coverage.coveredOutcomeCount}</strong></article></section><section className="card" style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th>CLO</th><th>Nội dung</th><th>Số câu</th><th>Gắn riêng</th><th>Kế thừa từ Unit</th><th>Vị trí câu hỏi</th></tr></thead><tbody>{coverage.data.map((row) => <tr key={row.code}><td><span className="exam-code">{row.code}</span></td><td>{row.name}</td><td>{row.itemCount}</td><td>{row.explicitlyMappedCount}</td><td>{row.unitInheritedCount}</td><td>{row.items.map((item) => `P${item.partNo} · ${item.sectionCode} · Câu ${item.itemNo}`).join(", ")}</td></tr>)}{coverage.data.length === 0 && <tr><td colSpan={6}>Chưa có câu hỏi nào được gắn hoặc kế thừa CLO.</td></tr>}</tbody></table></section></>}
  </main>;
}
