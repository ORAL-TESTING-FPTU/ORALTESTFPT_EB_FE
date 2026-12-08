import { Suspense } from "react";
import TemplatesClient from "./TemplatesClient";

async function TemplatesContent({ searchParams }: { searchParams: Promise<{ subjectId?: string }> }) {
  const { subjectId } = await searchParams;
  return <TemplatesClient initialSubjectId={subjectId ?? ""} />;
}

export default function TemplatesPage({ searchParams }: { searchParams: Promise<{ subjectId?: string }> }) {
  return <Suspense fallback={<main className="workspace-route-loading">Đang tải template...</main>}><TemplatesContent searchParams={searchParams} /></Suspense>;
}
