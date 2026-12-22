import { Suspense } from "react";
import { notFound } from "next/navigation";
import ExamCoverageClient from "./ExamCoverageClient";

async function ExamCoverageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const formId = Number(id);
  if (!Number.isSafeInteger(formId) || formId <= 0) notFound();
  return <ExamCoverageClient formId={formId} />;
}

export default function ExamCoveragePage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="builder-loading">Đang tải báo cáo CLO...</main>}><ExamCoverageContent params={params} /></Suspense>;
}
