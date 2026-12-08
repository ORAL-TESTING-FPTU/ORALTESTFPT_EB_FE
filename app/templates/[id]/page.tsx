import { Suspense } from "react";
import TemplateDetailClient from "./TemplateDetailClient";

async function TemplateContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TemplateDetailClient templateId={Number(id)} />;
}

export default function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="workspace-route-loading">Đang tải template...</main>}><TemplateContent params={params} /></Suspense>;
}
