import { Suspense } from "react";
import ConfigureExamClient from "./ConfigureExamClient";

async function ConfigureExamContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const formId = Number(id);

  return <ConfigureExamClient formId={formId} />;
}

export default function ConfigureExamPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="builder-loading">Đang mở cấu hình bộ đề...</main>}>
      <ConfigureExamContent params={params} />
    </Suspense>
  );
}
