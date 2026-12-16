import QuestionTypeBuilderClient from "./QuestionTypeBuilderClient";

export const instant = false;

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string; typeId?: string; category?: string }> }) {
  const { code, typeId, category } = await searchParams;
  return <QuestionTypeBuilderClient initialCode={code ?? ""} initialId={typeId} initialCategory={category ?? ""} />;
}
