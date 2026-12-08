import { Suspense } from "react";
import SubjectDetailClient from "./SubjectDetailClient";

async function SubjectDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SubjectDetailClient subjectId={id} />;
}

export default function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="workspace-route-loading">Đang tải môn học...</main>}><SubjectDetailContent params={params} /></Suspense>;
}
