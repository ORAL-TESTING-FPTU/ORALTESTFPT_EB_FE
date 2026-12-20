import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ExamQuestionAuthoring } from "@/components/question-bank/IndependentQuestionBank";

async function AuthoringContent({ params }: { params: Promise<{ id: string; sectionId: string }> }) {
  const { id, sectionId } = await params;
  const formId = Number(id);
  const targetSectionId = Number(sectionId);
  if (![formId, targetSectionId].every((value) => Number.isSafeInteger(value) && value > 0)) notFound();
  return <ExamQuestionAuthoring formId={formId} sectionId={targetSectionId} />;
}

export default function NewExamQuestionPage({ params }: { params: Promise<{ id: string; sectionId: string }> }) {
  return <Suspense fallback={<main className="builder-loading">Đang mở trình soạn câu hỏi…</main>}>
    <AuthoringContent params={params} />
  </Suspense>;
}
