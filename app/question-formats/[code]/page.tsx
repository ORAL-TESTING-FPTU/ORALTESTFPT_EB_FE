import QuestionTypeDetail from "../QuestionTypeDetail";

export const instant = false;

export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ category?: string }> }) {
  const [{ code }, { category }] = await Promise.all([params, searchParams]);
  return <QuestionTypeDetail code={decodeURIComponent(code)} returnCategory={category} />;
}
